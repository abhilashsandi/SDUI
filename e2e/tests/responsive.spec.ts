import { expect, test } from '../fixtures.js';

test('offer cards adapt to the viewport and demo photos load', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1120, height: 900 });
  await page.goto('/');
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(2);
  const position = (index: number) => cards.nth(index).evaluate((card) => {
    const { x, y } = card.getBoundingClientRect();
    return { x, y };
  });
  const [first, second] = await Promise.all([position(0), position(1)]);
  expect(first.y).toBe(second.y);
  expect(first.x).toBeLessThan(second.x);
  for (const image of await cards.locator('img').all()) {
    await expect.poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }

  await page.screenshot({ path: testInfo.outputPath('desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 320, height: 700 });
  const [top, bottom] = await Promise.all([position(0), position(1)]);
  expect(top.x).toBe(bottom.x);
  expect(top.y).toBeLessThan(bottom.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Display name' })).toBeVisible();
});
