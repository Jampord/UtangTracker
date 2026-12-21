import { expect, test } from '@playwright/test';
import { expectSignedInAs, requestCode, signIn } from './helpers/auth';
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
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
  await page.getByLabel('What should friends call you?').fill('Ana');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expectSignedInAs(page, 'Ana', email);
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

test('treats a capitalised, padded email as the same account', async ({ page }) => {
  const email = uniqueEmail('ana');
  await page.goto('/sign-in');
  await signIn(page, `  ${email.replace('@test.local', '@Test.Local').replace('ana', 'Ana')} `, { name: 'Ana' });
  await expectSignedInAs(page, 'Ana', email);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await signIn(page, email);
  await expectSignedInAs(page, 'Ana');
});

test('sends a new code on request', async ({ page }) => {
  const email = uniqueEmail('di');
  await page.goto('/sign-in');
  await requestCode(page, email);
  await readSignInEmail(email);
  await page.getByRole('button', { name: 'Send a new code' }).click();
  await expect(page.getByText('New code sent.')).toBeVisible();
});

test('shows a plain message for an empty group name', async ({ page }) => {
  const email = uniqueEmail('ed');
  await page.goto('/sign-in');
  await signIn(page, email, { name: 'Ed' });
  await page.goto('/groups/new');
  await page.getByRole('button', { name: 'Create group' }).click();
  await expect(page.getByText('Enter a group name.')).toBeVisible();
});

test.describe('before hydration', () => {
test.use({ serviceWorkers: 'block' });
test('typing before the page is ready is kept', async ({ page }) => {
  await page.route(/\/_next\/static\/chunks\/.*\.js/, (route) => {
    setTimeout(() => route.continue().catch(() => {}), 4000);
  });
  await page.goto('/sign-in', { waitUntil: 'commit' });
  const emailField = page.getByLabel('Email');
  await emailField.waitFor({ state: 'attached' });
  await expect(emailField).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Send code' })).toBeDisabled();
  await emailField.fill('ana@example.com');
  await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled({ timeout: 30_000 });
  await expect(emailField).toHaveValue('ana@example.com');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByLabel('Code')).toBeVisible({ timeout: 30_000 });
});
});
