import { spawn } from 'node:child_process';
import { Agent, createServer, get, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createLifecycle } from './lifecycle.js';
import { createLogger } from './logger.js';
import { setup } from './test-app.fixtures.js';

const logger = createLogger('silent');

/** A server whose `/slow` request is answered only when the test says so. */
async function start() {
  let finish = () => {};
  let entered = () => {};
  const inHandler = new Promise<void>((resolve) => (entered = resolve));
  const server: Server = createServer((request, response) => {
    if (request.url !== '/slow') return void response.end('ok');
    finish = () => response.end('done');
    entered();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const agent = new Agent({ keepAlive: true });
  const request = (path: string) =>
    new Promise<{ body: string; connection: string | undefined }>((resolve, reject) => {
      get({ port, path, agent, host: '127.0.0.1' }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve({ body, connection: response.headers.connection }));
      }).on('error', reject);
    });
  return { server, request, inHandler, finish: () => finish() };
}

describe('graceful shutdown (CAP-9)', () => {
  it('turns unready, keeps serving while draining, then lets requests in flight finish', async () => {
    const { server, request, inHandler, finish } = await start();
    const lifecycle = createLifecycle({ drainMs: 200, timeoutMs: 5000, logger });
    lifecycle.watch(server);
    const slow = request('/slow');
    await inHandler;

    let released = false;
    const done = lifecycle.shutdown(server, async () => void (released = true));
    expect(lifecycle.isDraining()).toBe(true);
    expect(lifecycle.shutdown(server, async () => {})).toBe(done);
    expect(await request('/')).toEqual({ body: 'ok', connection: 'close' });

    await expect.poll(() => server.listening).toBe(false);
    await expect(request('/')).rejects.toThrow('ECONNREFUSED');
    expect(released).toBe(false);
    finish();
    expect((await slow).body).toBe('done');
    expect(await done).toBe(0);
    expect(released).toBe(true);
  });

  it('gives up at the hard deadline and drops what is left', async () => {
    const { server, request, inHandler } = await start();
    const lifecycle = createLifecycle({ drainMs: 0, timeoutMs: 100, logger });
    const stuck = expect(request('/slow')).rejects.toThrow();
    await inHandler;
    expect(await lifecycle.shutdown(server, async () => {})).toBe(1);
    await stuck;
  });

  it('fails readiness, not liveness, once draining', async () => {
    let draining = false;
    const { app } = setup({ isDraining: () => draining });
    expect((await app.request('/readyz')).status).toBe(200);
    draining = true;
    const response = await app.request('/readyz');
    expect([response.status, await response.json()]).toEqual([503, { status: 'draining' }]);
    expect((await app.request('/healthz')).status).toBe(200);
  });

  // Windows cannot deliver SIGTERM to a child; Linux CI and the containers can.
  it.skipIf(process.platform === 'win32')(
    'exits cleanly on SIGTERM',
    async () => {
      const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, NODE_ENV: 'test', PORT: '4391', METRICS_PORT: '0' },
      });
      const exited = new Promise((resolve) => child.on('exit', resolve));
      await new Promise<void>((resolve) =>
        child.stdout.on('data', (chunk) => String(chunk).includes('bff listening') && resolve()),
      );
      child.kill('SIGTERM');
      expect(await exited).toBe(0);
    },
    30_000,
  );
});
