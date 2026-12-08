import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { BFF_PORT, KV_FILE, MOCKS_PORT, WEB_PORT } from './ports.js';

// Workers load this file too; only the main process may reset the content.
if (process.env.TEST_WORKER_INDEX === undefined) {
  copyFileSync(
    fileURLToPath(new URL('../apps/bff/content/screens.json', import.meta.url)),
    KV_FILE,
  );
}

const web = `http://localhost:${WEB_PORT}`;
const bff = `http://localhost:${BFF_PORT}`;
const mocks = `http://localhost:${MOCKS_PORT}`;

/** Runs the built apps: build the workspace first. */
export default defineConfig({
  testDir: './tests',
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: web, trace: 'retain-on-failure' },
  // Set PW_CHANNEL=msedge or chrome to use an installed browser instead of downloading one.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL },
    },
  ],
  webServer: [
    {
      command: 'node ../mocks/dist/server.js',
      url: `${mocks}/healthz`,
      env: { MOCKS_PORT: String(MOCKS_PORT) },
    },
    {
      command: 'node ../apps/bff/dist/server.js',
      url: `${bff}/healthz`,
      env: {
        PORT: String(BFF_PORT),
        KV_FILE,
        OFFERS_URL: mocks,
        PROFILE_URL: mocks,
        CORS_ORIGINS: web,
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: `node node_modules/next/dist/bin/next start --port ${WEB_PORT}`,
      cwd: '../apps/web',
      url: `${web}/session`,
      env: { BFF_URL: bff, BFF_PUBLIC_URL: bff },
    },
  ],
});
