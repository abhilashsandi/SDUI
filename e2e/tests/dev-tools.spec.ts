import { COMPONENT_TYPES } from '@sdui/schema';
import { expect, test, type Page } from '../fixtures.js';
import { BFF_PORT, PANEL_WEB_PORT } from '../ports.js';

const interactive = (page: Page) => expect(page.locator('main[data-interactive=true]')).toBeVisible();
const panel = (page: Page) => page.locator('details.dev-panel');

test.afterEach(async ({ bff }) => bff.start());

test('the gallery shows every catalog type without the BFF', async ({ page, bff }) => {
  await bff.stop();
  const toBff: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).port === String(BFF_PORT)) toBff.push(request.url());
  });

  await page.goto('/gallery');
  await interactive(page);
  for (const type of COMPONENT_TYPES) {
    const section = page.getByRole('region', { name: type, exact: true });
    await expect(section.locator('.sdui-stack > *').first()).toBeVisible();
  }
  await page.getByRole('button', { name: 'Primary', exact: true }).click();
  await expect(page.getByText('Primary pressed')).toBeVisible();
  expect(toBff).toEqual([]);
});

test('a production build has no developer panel unless enabled', async ({ page }) => {
  await page.goto('/');
  await interactive(page);
  await expect(page.getByRole('heading', { name: /^Welcome back, / })).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
});

test('the enabled developer panel shows rev, source and JSON, not the token', async ({
  page,
  context,
}) => {
  await page.goto(`http://localhost:${PANEL_WEB_PORT}/`);
  await interactive(page);
  await panel(page).locator('summary').click();

  const json = page.getByLabel('Raw screen JSON');
  await expect(json).toBeVisible();
  const shown = JSON.parse(await json.innerText());
  expect(shown.screenId).toBe('home');
  await expect(page.getByTestId('dev-rev')).toHaveText(shown.rev);
  await expect(page.getByTestId('dev-source')).toHaveText('template');

  const token = (await context.cookies()).find((cookie) => cookie.name === 'sdui_token')?.value;
  expect(token).toBeTruthy();
  expect(await panel(page).innerText()).not.toContain(token);

  // Nor does the server HTML, which carries the props the panel is rendered from.
  const response = await page.request.get(`http://localhost:${PANEL_WEB_PORT}/`);
  // Sent with this token, so no new one was issued for it.
  expect(response.headers()['set-cookie']).toBeUndefined();
  const html = await response.text();
  expect(html).toContain('dev-panel');
  expect(html).not.toContain(token);
});
