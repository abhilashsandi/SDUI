import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '../fixtures.js';
import { KV_FILE } from '../ports.js';

/** Controls respond only once React has taken over the server HTML. */
const interactive = (page: Page) => expect(page.locator('main[data-interactive=true]')).toBeVisible();

test('load home, navigate and submit the profile form', async ({ page }) => {
  await page.goto('/');
  await interactive(page);
  await expect(page.getByRole('heading', { name: 'Welcome back, Asha' })).toBeVisible();

  await page.getByRole('button', { name: 'See all offers' }).click();
  await expect(page).toHaveURL(/\/offers$/);
  await page.getByRole('button', { name: 'View offer' }).first().click();
  await expect(page).toHaveURL(/\/offers\/offer-coffee$/);
  await page.getByRole('button', { name: 'Claim offer' }).click();
  await expect(page.getByText('Offer claimed')).toBeVisible();

  await page.getByRole('button', { name: 'Back to offers' }).click();
  await page.getByRole('button', { name: 'Back to home' }).click();
  await page.getByRole('button', { name: 'Your profile' }).click();
  await expect(page).toHaveURL(/\/profile$/);

  const name = page.getByRole('textbox', { name: 'Display name' });
  await name.fill('');
  await page.getByRole('button', { name: 'Save' }).click();
  // Next's route announcer is also an alert, so look for the message itself.
  await expect(page.getByRole('alert').filter({ hasText: 'Required' })).toBeVisible();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Profile not saved')).toBeVisible();

  await name.fill('Ravi');
  await name.press('Enter');
  await expect(page.getByText('Profile saved')).toBeVisible();

  await page.getByRole('button', { name: 'Back to home' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back, Ravi' })).toBeVisible();
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the server HTML has the text, and a KV edit shows on the next load', async ({ page }) => {
    await page.goto('/offers');
    await expect(page.getByRole('heading', { name: 'All offers' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Free coffee on Fridays' })).toBeVisible();

    // The compiled theme styles both the app shell and BFF-authored cards before hydration.
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 251, 250)');
    await expect(page.getByRole('button', { name: 'View offer' }).first())
      .toHaveCSS('background-color', 'rgb(175, 32, 56)');

    const original = readFileSync(KV_FILE, 'utf8');
    const content = JSON.parse(original);
    content.offers = { sections: ['home', 'offers'], copy: { offersTitle: 'Fresh deals' } };
    writeFileSync(KV_FILE, JSON.stringify(content));
    try {
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Fresh deals' })).toBeVisible();
      await expect(page.locator('main .sdui-stack > *').first()).toHaveText('Back to home');
    } finally {
      writeFileSync(KV_FILE, original);
    }
  });
});
