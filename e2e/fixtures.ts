import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { test as base } from '@playwright/test';
import {
  BFF_PORT,
  FLAGS_FILE,
  KV_FILE,
  MOCKS_PORT,
  PANEL_WEB_PORT,
  WEB_PORT,
} from './ports.js';

const url = `http://localhost:${BFF_PORT}/healthz`;
const server = fileURLToPath(new URL('../apps/bff/dist/server.js', import.meta.url));
const answers = () =>
  fetch(url).then(
    (response) => response.ok,
    () => false,
  );

/** The BFF is run here, not by `webServer`, so that a test can take it offline. */
function createBff() {
  let child: ChildProcess | undefined;
  return {
    async start() {
      if (child) return;
      if (await answers()) throw new Error(`port ${BFF_PORT} is already in use`);
      const mocks = `http://localhost:${MOCKS_PORT}`;
      child = spawn(process.execPath, [server], {
        stdio: 'inherit',
        env: {
          ...process.env,
          NODE_ENV: 'development',
          PORT: String(BFF_PORT),
          KV_FILE,
          FLAGS_FILE,
          OFFERS_URL: mocks,
          PROFILE_URL: mocks,
          CORS_ORIGINS: `http://localhost:${WEB_PORT},http://localhost:${PANEL_WEB_PORT}`,
          LOG_LEVEL: 'silent',
          // No metrics port, so a running stack cannot clash with the test.
          METRICS_PORT: '0',
        },
      });
      // A cold start on a busy computer can take more than 10 seconds.
      const deadline = Date.now() + 50_000;
      while (!(await answers())) {
        if (Date.now() > deadline || child.exitCode !== null) {
          throw new Error('the BFF did not start');
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    },
    async stop() {
      if (!child) return;
      const exited = child.exitCode === null ? once(child, 'exit') : undefined;
      child.kill();
      await exited;
      child = undefined;
    },
  };
}

export const test = base.extend<object, { bff: ReturnType<typeof createBff> }>({
  bff: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const bff = createBff();
      await bff.start();
      await use(bff);
      await bff.stop();
    },
    { scope: 'worker', auto: true, timeout: 60_000 },
  ],
});
export { expect, type Page } from '@playwright/test';
