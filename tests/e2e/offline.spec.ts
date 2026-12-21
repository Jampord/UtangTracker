import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { openAccountMenu, signIn, uniqueEmail } from './helpers/auth';
import { addExpense, groupIdFrom } from './helpers/expenses';
import { createGroupWithPlaceholder } from './helpers/groups';
import { openGroup, openPaymentForm, RECEIPT_FIXTURE, setupPair, submitPayment } from './helpers/payments';

// The service worker is registered only in production builds. To run these locally:
// NEXT_DIST_DIR=.next-e2e npm run build && CI=1 npx playwright test offline --workers=1
test.skip(!process.env.CI, 'needs the production service worker');

async function serviceWorkerReady(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

async function isSaved(page: Page, url: string): Promise<boolean> {
  return page.evaluate(async (u) => Boolean(await caches.match(u)), url);
}

async function waitUntilSaved(page: Page, url: string): Promise<void> {
  await serviceWorkerReady(page);
  await expect.poll(() => isSaved(page, url), { timeout: 30_000 }).toBe(true);
}

async function expectOfflinePage(page: Page): Promise<void> {
  await expect(page.getByText("You're offline", { exact: true })).toBeVisible();
  await expect(
    page.getByText("This page isn't saved on your phone yet. Open it once with a connection, and it will be here next time."),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to your groups' })).toHaveAttribute('href', '/');
}

/** Ana's group with a balance, opened from home with an in-app navigation and saved by the service worker. */
async function visitGroup(page: Page): Promise<{ name: string; groupUrl: string }> {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  const name = `Offline ${randomUUID().slice(0, 8)}`;
  await createGroupWithPlaceholder(page, name, 'Ben');
  const groupId = groupIdFrom(page);
  await addExpense(page, groupId, { description: 'Samgyup', amount: '300', mode: 'equal' });
  // Setup already saved the group page before the expense; start clean so the visit below is what gets saved.
  await serviceWorkerReady(page);
  await page.evaluate(() => caches.delete('pages-v1'));

  await page.goto('/');
  await page.getByRole('link', { name: new RegExp(name) }).click();
  const groupUrl = `/groups/${groupId}`;
  await expect(page).toHaveURL(new RegExp(`${groupUrl}$`));
  await expect(page.getByText(/^Ben owes you\s*₱150\.00$/)).toBeVisible();
  await waitUntilSaved(page, groupUrl);
  return { name, groupUrl };
}

test('a visited group opens offline', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { name, groupUrl } = await visitGroup(page);
  const saved = await page.evaluate(async () => {
    const urls = async (name: string) => (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname + new URL(r.url).search);
    return { pages: await urls('pages-v1'), files: await urls('static-v1') };
  });
  expect(saved.pages).toContain(groupUrl);
  for (const url of saved.pages) expect(url).not.toMatch(/_rsc|^\/api\/|^\/sign-in|^\/verify|^\/join|^\/onboarding|\/receipt/);
  for (const url of saved.files) expect(url).toMatch(/^\/_next\/static\/|\.(woff2?|ttf|otf)$/);

  await context.setOffline(true);
  await page.goto(groupUrl);
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByText(/^Ben owes you\s*₱150\.00$/)).toBeVisible();
  const savedAt = await page.locator('html').getAttribute('data-saved-at');
  expect(Date.now() - Date.parse(savedAt ?? '')).toBeLessThan(10 * 60_000);

  // A tapped link loads the whole page, so the saved copy of home answers it.
  await page.getByRole('link', { name: 'May Utang Ako?' }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();
});

test('a never-visited page shows the offline page', async ({ page, context }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await serviceWorkerReady(page);

  await context.setOffline(true);
  await page.goto(`/groups/${randomUUID()}`);
  await expectOfflinePage(page);
});

test('sign-out clears saved pages', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { groupUrl } = await visitGroup(page);

  await openAccountMenu(page);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(await isSaved(page, groupUrl)).toBe(false);
  expect(await page.evaluate(() => caches.keys())).not.toContain('pages-v1');

  await context.setOffline(true);
  await page.goto(groupUrl);
  await expectOfflinePage(page);
});

test('a session that ended without Sign out clears saved pages', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { groupUrl } = await visitGroup(page);

  // The session expired or was revoked: the next visit online lands on sign-in.
  await context.clearCookies();
  await page.goto(groupUrl);
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain('pages-v1');

  await context.setOffline(true);
  await page.goto(groupUrl);
  await expectOfflinePage(page);
});

test('a copy older than 30 days is not shown', async ({ page, context }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await serviceWorkerReady(page);
  const oldUrl = `/groups/${randomUUID()}`;
  await page.evaluate(async (url) => {
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    const cache = await caches.open('pages-v1');
    await cache.put(url, new Response('<html><body>Old balances</body></html>', {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'x-saved-at': old },
    }));
  }, oldUrl);

  await context.setOffline(true);
  await page.goto(oldUrl);
  await expectOfflinePage(page);
  await expect(page.getByText('Old balances')).toHaveCount(0);
});

test('receipts are never saved', async ({ browser }) => {
  test.setTimeout(300_000);
  const { ben, groupId } = await setupPair(browser, 'Offline receipts');

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await ben.getByLabel(/Screenshot/).setInputFiles(RECEIPT_FIXTURE);
  await submitPayment(ben);
  await expect(ben.getByText('Payment recorded')).toBeVisible();
  await ben.getByRole('link', { name: /You paid Ana/ }).click();
  await expect(ben).toHaveURL(/\/payments\/[0-9a-f-]+$/);
  const paymentUrl = new URL(ben.url()).pathname;
  await waitUntilSaved(ben, paymentUrl);

  // Load it again under the service worker so the receipt request goes through it.
  await ben.reload();
  expect(await ben.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const receipt = ben.getByRole('img', { name: 'Receipt' });
  await expect.poll(() => receipt.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const receiptUrl = await receipt.getAttribute('src');
  expect(receiptUrl).toMatch(/\/receipt$/);
  expect(await isSaved(ben, receiptUrl!)).toBe(false);
});

test('saved page survives a new service worker', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { name, groupUrl } = await visitGroup(page);

  // What a deploy does: a new worker installs and activates. Unregistering and registering the same
  // script again doesn't do that in Chromium (it revives the old registration), so this registers a
  // different script URL with the same code, which runs install and activate like a changed sw.js.
  const fresh = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.register('/sw.js?deploy=2');
    const worker = reg.installing ?? reg.waiting;
    if (!worker) return false;
    await new Promise<void>((resolve) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve();
      });
    });
    return true;
  });
  expect(fresh).toBe(true);
  const keys = await page.evaluate(() => caches.keys());
  expect(keys).toContain('pages-v1');
  expect(keys).toContain('static-v1');

  await context.setOffline(true);
  await page.goto(groupUrl);
  await expect(page.getByRole('heading', { name })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(246, 247, 249)');
});

test('the banner says how old the page is', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { groupUrl } = await visitGroup(page);
  await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toHaveCount(0);

  await context.setOffline(true);
  await page.goto(groupUrl);
  await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toHaveText(
    /You're offline\. Changes need a connection\. Saved (just now|\d+ minutes? ago)\./,
  );
});

test('buttons that change things are off', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { groupUrl } = await visitGroup(page);

  await context.setOffline(true);
  await page.goto(groupUrl);
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Leave group' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Copy' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Singil/ })).toBeEnabled();

  await openAccountMenu(page);
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeDisabled();
});

test('the banner shows on sign-in too', async ({ page, context }) => {
  await page.goto('/sign-in');
  const banner = page.getByRole('status').filter({ hasText: "You're offline" });
  await expect(banner).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled();

  await context.setOffline(true);
  await expect(banner).toHaveText("You're offline. Changes need a connection.");
  await expect(page.getByRole('button', { name: 'Send code' })).toBeDisabled();
});

test('the offline page reloads to the real page when the connection returns', async ({ page, context }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await serviceWorkerReady(page);
  const url = `/groups/${randomUUID()}`;

  await context.setOffline(true);
  await page.goto(url);
  await expectOfflinePage(page);
  await expect(page.locator('html')).toHaveAttribute('data-offline-fallback', /.*/);

  await context.setOffline(false);
  await expect(page.getByText("This page isn't saved on your phone yet.")).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-offline-fallback', /.*/);
});

test('coming back online reloads', async ({ page, context }) => {
  test.setTimeout(180_000);
  const { groupUrl } = await visitGroup(page);

  await context.setOffline(true);
  await page.goto(groupUrl);
  const banner = page.getByRole('status').filter({ hasText: "You're offline" });
  await expect(banner).toBeVisible();

  await context.setOffline(false);
  await expect(banner).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-saved-at', /.+/);
  await expect(page.getByRole('button', { name: 'Leave group' })).toBeEnabled();
});
