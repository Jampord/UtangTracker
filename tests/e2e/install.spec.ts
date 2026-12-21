import { expect, test } from '@playwright/test';
import { signIn, uniqueEmail } from './helpers/auth';
import { createGroupWithPlaceholder } from './helpers/groups';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

test('manifest is valid', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  const manifest = await res.json();
  expect(manifest.short_name).toBe('May Utang Ako?');
  expect(manifest.display).toBe('standalone');
  expect(manifest.icons).toHaveLength(3);
  for (const icon of manifest.icons) {
    const png = await request.get(icon.src);
    expect(png.status(), icon.src).toBe(200);
    expect(png.headers()['content-type'], icon.src).toContain('image/png');
  }
});

test('install card on iPhone, dismissed for good', async ({ browser }) => {
  const context = await browser.newContext({ userAgent: IPHONE_UA, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await page.goto('/');
  await expect(page.getByText('Add May Utang Ako? to your home screen')).toBeVisible();
  await expect(page.getByText('Tap Share, then Add to Home Screen.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Install app' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByText('Tap Share, then Add to Home Screen.')).toBeHidden();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your groups' })).toBeVisible();
  await expect(page.getByText('Tap Share, then Add to Home Screen.')).toBeHidden();
  await context.close();
});

test('install card on Android offers the install prompt', async ({ page }) => {
  await page.addInitScript(() => {
    // Fire repeatedly so the event lands whether or not the page has hydrated yet.
    const timer = setInterval(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void> };
      e.prompt = async () => {
        (window as unknown as { __prompted: boolean }).__prompted = true;
      };
      window.dispatchEvent(e);
    }, 300);
    setTimeout(() => clearInterval(timer), 15_000);
  });
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await page.goto('/');
  await expect(page.getByText('Open it like an app, even on a slow connection.')).toBeVisible();
  await page.getByRole('button', { name: 'Install app' }).click();
  expect(await page.evaluate(() => (window as unknown as { __prompted?: boolean }).__prompted)).toBe(true);
});

test('install prompt fired on a group page is still offered on home', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Deep link', 'Ben');
  await expect(page).toHaveURL(/\/groups\//);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void> };
    e.prompt = async () => {};
    window.dispatchEvent(e);
  });
  await page.getByRole('link', { name: 'May Utang Ako?' }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible();
});
