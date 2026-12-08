/// <reference lib="dom" />
import { expect, test, type Page } from '../fixtures.js';

const interactive = (page: Page) => expect(page.locator('main[data-interactive=true]')).toBeVisible();
const greeting = (page: Page) => page.getByRole('heading', { name: /^Welcome back, / });
const staleNotice = (page: Page) => page.getByText('You are seeing a saved copy of this screen.');
const unavailable = (page: Page) => page.getByText('This screen is unavailable right now.');

/** The keys of the saved screens. Does not create the database: the app must do that. */
const savedScreens = (page: Page) =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some((db) => db.name === 'sdui')) return [];
    return new Promise<string[]>((resolve, reject) => {
      const open = indexedDB.open('sdui');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const keys = open.result.transaction('screens').objectStore('screens').getAllKeys();
        keys.onsuccess = () => {
          open.result.close();
          resolve(keys.result.map(String));
        };
      };
    });
  });

const saved = (page: Page, route: string) =>
  expect
    .poll(async () => (await savedScreens(page)).some((key) => key.includes(`"${route}"`)))
    .toBe(true);

async function visitHome(page: Page) {
  await page.goto('/');
  await interactive(page);
  await expect(greeting(page)).toBeVisible();
  await saved(page, 'home');
}

test.afterEach(async ({ bff }) => bff.start());

test('with the BFF offline, shows the last-good screen with a notice', async ({ page, bff }) => {
  await page.goto('/offers');
  await saved(page, 'offers');
  await visitHome(page);
  await expect(staleNotice(page)).toBeHidden();

  await bff.stop();
  await page.reload();
  await expect(greeting(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Free coffee on Fridays' })).toBeVisible();
  await expect(staleNotice(page)).toBeVisible();

  // Navigating in the app falls through to the saved copy too.
  await page.getByRole('button', { name: 'See all offers' }).click();
  await expect(page.getByRole('heading', { name: 'All offers' })).toBeVisible();
  await expect(staleNotice(page)).toBeVisible();

  // Never visited, so there is nothing to show.
  await page.goto('/profile');
  await expect(unavailable(page)).toBeVisible();

  await bff.start();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('textbox', { name: 'Display name' })).toBeVisible();
});

test('never shows one user the saved screen of another', async ({ page, context, bff }) => {
  await visitHome(page);
  await bff.stop();

  const claims = Buffer.from(JSON.stringify({ sub: 'user-2' })).toString('base64url');
  const [cookie] = (await context.cookies()).filter((item) => item.name === 'sdui_token');
  if (!cookie) throw new Error('no token cookie');
  await context.addCookies([{ ...cookie, value: `x.${claims}.y` }]);

  await page.reload();
  await expect(unavailable(page)).toBeVisible();
  await expect(greeting(page)).toBeHidden();
});

test('asks for an update, and drops the saved copy', async ({ page, bff }) => {
  await visitHome(page);
  await bff.stop();
  await page.route('**/v1/screens/home', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': new URL(page.url()).origin },
      json: { schemaVersion: 1, status: 'update_required', screenId: 'home' },
    }),
  );
  await page.reload();
  await expect(page.getByText('Update the app to see this screen.')).toBeVisible();
  await expect.poll(() => savedScreens(page)).toEqual([]);

  await page.unroute('**/v1/screens/home');
  await page.reload();
  await expect(unavailable(page)).toBeVisible();
});
