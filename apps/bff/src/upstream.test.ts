import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUpstream } from './upstream.js';

const sockets = new Set<unknown>();
const server = createServer((request, response) => {
  sockets.add(request.socket);
  let body = '';
  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    const delay = request.url?.includes('offers') ? 500 : 0;
    setTimeout(() => {
      response.setHeader('content-type', 'application/json');
      if (request.url?.includes('missing')) {
        response.statusCode = 404;
        return void response.end('{"error":"not_found"}');
      }
      response.end(JSON.stringify({ method: request.method, body }));
    }, delay);
  });
});
let url = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe('pooled upstream client', () => {
  const upstream = (timeoutMs: number) =>
    createUpstream({ offersUrl: url, profileUrl: url, timeoutMs });

  it('sends the body and keeps connections alive', async () => {
    const client = upstream(10_000);
    const params = { path: { userId: 'user-1' } };
    const first = await client.profile.PATCH('/profiles/{userId}', {
      params,
      body: { displayName: 'A' },
    });
    for (let i = 0; i < 5; i += 1) await client.profile.GET('/profiles/{userId}', { params });
    expect(first.data).toEqual({ method: 'PATCH', body: '{"displayName":"A"}' });
    // Six requests; a socket may still be busy when the next one starts, hence not always one.
    expect(sockets.size).toBeLessThanOrEqual(2);
  });

  it('passes on an error status and its JSON body', async () => {
    const params = { path: { userId: 'missing' } };
    const { response, error } = await upstream(10_000).profile.GET('/profiles/{userId}', { params });
    expect([response.status, error]).toEqual([404, { error: 'not_found' }]);
  });

  it('gives up after the timeout', async () => {
    await expect(upstream(100).offers.GET('/offers')).rejects.toThrow();
  });
});
