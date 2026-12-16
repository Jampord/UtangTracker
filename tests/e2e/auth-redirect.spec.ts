import { expect, test } from '@playwright/test';
import { signIn, uniqueEmail } from './helpers/auth';

test('signed-out deep link returns after sign-in', async ({ page }) => {
  const res = await page.request.get('/groups/new', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()['location']).toBe('/sign-in?next=%2Fgroups%2Fnew');
  await page.goto('/groups/new');
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await expect(page).toHaveURL(/\/groups\/new$/);
  await expect(page.getByLabel('Group name')).toBeVisible();
});
