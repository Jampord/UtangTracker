import { expect, test } from '@playwright/test';
import { requestCode } from './helpers/auth';
import { readSignInEmail, uniqueEmail } from './helpers/mail';

test('signs in with the emailed code and picks a name', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByText('Do I owe you?')).toBeVisible();
  const email = uniqueEmail('ana');
  await requestCode(page, email.toUpperCase());
  const { otp } = await readSignInEmail(email);
  await page.getByLabel('Code').fill(otp);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('What should friends call you?').fill('Ana');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Signed in as Ana')).toBeVisible();
});

test('signs in by opening the emailed link', async ({ page }) => {
  const email = uniqueEmail('ben');
  await page.goto('/sign-in');
  await requestCode(page, email);
  const { link } = await readSignInEmail(email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/onboarding/);
});

test('explains a wrong code', async ({ page }) => {
  const email = uniqueEmail('cy');
  await page.goto('/sign-in');
  await requestCode(page, email);
  await readSignInEmail(email);
  await page.getByLabel('Code').fill('000000');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(
    page.getByText('That code is wrong or expired. Check the latest email or send a new code.'),
  ).toBeVisible();
});
