import { expect, test } from '@playwright/test';
import { openAccountMenu, signIn, uniqueEmail } from './helpers/auth';

test('theme follows the system and can be overridden', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await openAccountMenu(page);
  await page.getByRole('menuitemradio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
});
