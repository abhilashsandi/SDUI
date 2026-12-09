import { expect, test, type Page } from '../fixtures.js';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Screen JSON' });
const preview = (page: Page) => page.getByTestId('preview');
const status = (page: Page) => page.locator('.playground-problems [role=status]');
const line = (page: Page, text: string) => page.locator('.cm-line').filter({ hasText: text });

/** The editor only draws the lines near the visible part, so a line further down needs a scroll. */
async function scrollTo(page: Page, text: string) {
  await editor(page).hover();
  await expect(async () => {
    if (!(await line(page, text).isVisible())) await page.mouse.wheel(0, 150);
    await expect(line(page, text)).toBeVisible({ timeout: 250 });
  }).toPass();
}

/** Selects a piece of text in the editor the way a person would, with a double click. */
const word = (page: Page, text: string, value: string) =>
  line(page, text).getByText(value).dblclick();

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Playground' }).click();
  await expect(page.locator('main[data-interactive=true]')).toBeVisible();
  await expect(editor(page)).toBeVisible();
});

test('typing in the JSON changes the preview, and a mistake keeps the last screen', async ({ page }) => {
  await expect(preview(page).getByRole('heading', { name: 'Free coffee on Fridays' })).toBeVisible();

  await line(page, '"title": "This week"').click();
  await page.keyboard.press('End');
  for (let i = 0; i < 2; i += 1) await page.keyboard.press('ArrowLeft');
  await page.keyboard.type(' only');
  await expect(preview(page).getByRole('heading', { name: 'This week only' })).toBeVisible();
  await expect(status(page)).toContainText('Valid');

  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await expect(page.getByText('Add a comma after this.').first()).toBeVisible();
  await expect(status(page)).toContainText('last version that worked');
  await expect(preview(page).getByRole('heading', { name: 'This week only' })).toBeVisible();

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(preview(page).getByRole('heading', { name: 'This week', exact: true })).toBeVisible();
  await expect(status(page)).toContainText('Valid');
});

test('the help explains the cursor position and changes values', async ({ page }) => {
  const help = page.getByRole('region', { name: 'Help at the cursor' });
  await word(page, '"gap": "lg"', '"lg"');
  await expect(help).toContainText('Space between the children.');
  await help.getByRole('button', { name: 'none' }).click();
  await expect(line(page, '"gap": "none"')).toBeVisible();
  await expect(help.getByRole('button', { name: 'none' })).toHaveAttribute('aria-pressed', 'true');

  await scrollTo(page, '"badge": "New"');
  await line(page, '"badge": "New"').click();
  await help.getByRole('button', { name: 'expiresLabel' }).click();
  await expect(preview(page).getByText('Ends on Sunday')).toBeVisible();
  await expect(status(page)).toContainText('Valid');
});

test('suggestions complete a value', async ({ page }) => {
  await word(page, '"gap": "lg"', '"lg"');
  await page.keyboard.press('ControlOrMeta+Space');
  await page.getByRole('option', { name: 'xl' }).click();
  await expect(line(page, '"gap": "xl"')).toBeVisible();
  await expect(status(page)).toContainText('Valid');
});

test('an unknown component is left out, and the reason is shown', async ({ page }) => {
  await page.getByLabel('Start from').selectOption('Unknown component');
  await expect(preview(page).getByText('Summer sale')).toBeVisible();
  await expect(preview(page).getByText('is missing, because')).toBeVisible();
  await expect(status(page)).toContainText('The server would not send this');
  await expect(page.locator('.playground-problems')).toContainText('promo > type');
});

test('a form can be filled in and its action is only announced', async ({ page }) => {
  await page.getByLabel('Start from').selectOption('Form');
  await preview(page).getByRole('textbox', { name: 'Display name' }).fill('Robin');
  await preview(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Profile saved', { exact: true })).toBeVisible();
});

test('the panes stack on a phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const top = (selector: string) =>
    page.locator(selector).evaluate((element) => element.getBoundingClientRect().y);
  expect(await top('.playground-json')).toBeLessThan(await top('.playground-preview'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
