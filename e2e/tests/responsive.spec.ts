import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from '../fixtures.js';
import { FLAGS_FILE } from '../ports.js';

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

test('generated and fallback screens use the same page layout', async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 900 });
  const original = readFileSync(FLAGS_FILE, 'utf8');
  const left = (selector: string) =>
    page.locator(selector).first().evaluate((element) => element.getBoundingClientRect().x);
  try {
    for (const [flag, source] of [['on', 'llm'], ['off', 'fallback']] as const) {
      writeFileSync(FLAGS_FILE, JSON.stringify({ 'llm.screens': { default: flag } }));
      await page.goto('/generated');
      await expect(page.getByTestId('screen-source')).toHaveText(source);
      // The page supplies the gutter, so the screen lines up with the header and source line.
      expect(await left('main > .sdui-stack > *')).toBe(await left('.source-badge'));
    }
    // The fallback is the home template, so its cards sit side by side too.
    const tops = await page.getByRole('article').evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().y));
    expect(tops).toHaveLength(2);
    expect(tops[0]).toBe(tops[1]);
  } finally {
    writeFileSync(FLAGS_FILE, original);
  }
});
