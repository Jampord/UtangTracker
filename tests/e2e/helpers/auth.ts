import { expect, type Page } from '@playwright/test';
import { readSignInEmail } from './mail';

export { uniqueEmail } from './mail';

export async function requestCode(page: Page, email: string): Promise<void> {
  const send = page.getByRole('button', { name: 'Send code' });
  await expect(send).toBeEnabled(); // enabled only after hydration; typing earlier would be reset
  await page.getByLabel('Email').fill(email);
  await send.click();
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
    await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
    await nameField.fill(opts.name ?? 'Test User');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((url) => !url.pathname.startsWith('/onboarding'), { timeout: 30_000 });
  }
}
