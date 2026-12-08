import { copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import {
  BFF_PORT,
  FLAGS_FILE,
  KV_FILE,
  MOCKS_PORT,
  PANEL_WEB_PORT,
  WEB_PORT,
} from './ports.js';

// Workers load this file too; only the main process may reset the content.
if (process.env.TEST_WORKER_INDEX === undefined) {
  copyFileSync(
    fileURLToPath(new URL('../apps/bff/content/screens.json', import.meta.url)),
    KV_FILE,
  );
  writeFileSync(FLAGS_FILE, JSON.stringify({ 'home.variant': { default: 'a' } }));
}

// The first web server must run with the default, whatever the shell has set.
delete process.env.SDUI_DEV_PANEL;

const web = `http://localhost:${WEB_PORT}`;
const panelWeb = `http://localhost:${PANEL_WEB_PORT}`;
const bff = `http://localhost:${BFF_PORT}`;
const mocks = `http://localhost:${MOCKS_PORT}`;

/** Runs the built apps: build the workspace first. `fixtures.ts` runs the BFF. */
export default defineConfig({
  testDir: './tests',
  retries: 0,
  // The tests share the ports and content files, and one stops the BFF.
  workers: 1,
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
      command: `node node_modules/next/dist/bin/next start --port ${WEB_PORT}`,
      cwd: '../apps/web',
      url: `${web}/session`,
      env: { BFF_URL: bff, BFF_PUBLIC_URL: bff },
    },
    {
      command: `node node_modules/next/dist/bin/next start --port ${PANEL_WEB_PORT}`,
      cwd: '../apps/web',
      url: `${panelWeb}/session`,
      env: { BFF_URL: bff, BFF_PUBLIC_URL: bff, SDUI_DEV_PANEL: 'true' },
    },
  ],
});
