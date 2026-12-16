import { expect, type Page } from '@playwright/test';
import { readSignInEmail } from './mail';

export { uniqueEmail } from './mail';

// A click before hydration submits the form natively (no request), so retry until the request fires.
export async function requestCode(page: Page, email: string): Promise<void> {
  await expect(async () => {
    await page.getByLabel('Email').fill(email);
    const sent = page.waitForRequest((r) => r.url().includes('send-verification-otp'), { timeout: 3_000 });
    await page.getByRole('button', { name: 'Send code' }).click();
    await sent;
  }).toPass({ timeout: 45_000 });
  await expect(page.getByLabel('Code')).toBeVisible({ timeout: 30_000 });
}

export async function signIn(
  page: Page,
  email: string,
  opts: { via?: 'code' | 'link'; name?: string } = {},
): Promise<void> {
  if (!new URL(page.url(), 'http://localhost').pathname.startsWith('/sign-in')) {
    await page.goto('/sign-in');
  }
  await requestCode(page, email);
  const { otp, link } = await readSignInEmail(email);
  if (opts.via === 'link') {
    await page.goto(link);
  } else {
    await page.getByLabel('Code').fill(otp);
    await page.getByRole('button', { name: 'Sign in' }).click();
  }
  const nameField = page.getByLabel('What should friends call you?');
  const signedIn = page.getByRole('button', { name: 'Sign out' });
  await expect(nameField.or(signedIn)).toBeVisible({ timeout: 30_000 });
  if (await nameField.isVisible()) {
    await nameField.fill(opts.name ?? 'Test User');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((url) => !url.pathname.startsWith('/onboarding'), { timeout: 30_000 });
  }
}
