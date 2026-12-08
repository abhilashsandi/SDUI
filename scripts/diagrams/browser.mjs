/* mermaid-cli needs a Chromium. This finds an installed one, so nothing has to be downloaded. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const windows = (env) =>
  [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((root) => [
      join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ]);

const unix = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/microsoft-edge', '/usr/bin/chromium'],
};

/**
 * `PUPPETEER_EXECUTABLE_PATH` wins. Undefined leaves the choice to Puppeteer, which then needs
 * `pnpm exec puppeteer browsers install chrome-headless-shell` to have been run.
 */
export function findBrowser(env = process.env, platform = process.platform) {
  if (env.PUPPETEER_EXECUTABLE_PATH) return env.PUPPETEER_EXECUTABLE_PATH;
  const candidates = platform === 'win32' ? windows(env) : (unix[platform] ?? []);
  return candidates.find((path) => existsSync(path));
}
