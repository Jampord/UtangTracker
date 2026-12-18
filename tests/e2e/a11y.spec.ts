import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueEmail } from './helpers/auth';
import { createGroupWithPlaceholder } from './helpers/groups';
import { openGroup, openPaymentForm, setupPair, submitPayment } from './helpers/payments';

async function expectNoSeriousViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious, label).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`no serious axe violations (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/sign-in');
    await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled();
    await expectNoSeriousViolations(page, 'sign-in');

    await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
    await createGroupWithPlaceholder(page, 'Barkada', 'Ben');
    const groupPath = new URL(page.url()).pathname;
    await expectNoSeriousViolations(page, 'group');

    await page.goto('/');
    await expect(page.getByText('Barkada')).toBeVisible();
    await expectNoSeriousViolations(page, 'home');

    await page.goto(`${groupPath}/settings`);
    await expect(page.getByRole('heading', { name: 'Group settings' })).toBeVisible();
    await expectNoSeriousViolations(page, 'settings');
  });
}

async function checkBothThemes(page: Page, label: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await expectNoSeriousViolations(page, `${label} (${colorScheme})`);
  }
}

test('no serious axe violations on payment and dispute screens', async ({ browser }) => {
  test.setTimeout(240_000);
  const { ana, ben, groupId } = await setupPair(browser, 'Axe M3');
  const group = `/groups/${groupId}`;

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await ben.getByLabel('Amount', { exact: true }).fill('50');
  await checkBothThemes(ben, 'payment form');
  await submitPayment(ben);
  await expect(ben.getByText('₱50.00 waiting for Ana to confirm')).toBeVisible();
  await checkBothThemes(ben, 'group, payer view');

  await openGroup(ana, groupId);
  await expect(ana.getByRole('heading', { name: 'Waiting for you' })).toBeVisible();
  await checkBothThemes(ana, 'group with balances, waiting panel and payments');

  await ana.getByRole('link', { name: /Ben paid you/ }).first().click();
  await expect(ana).toHaveURL(/\/payments\/[0-9a-f-]+$/);
  await expect(ana.getByRole('button', { name: 'Confirm payment' })).toBeEnabled();
  await checkBothThemes(ana, 'pending payment');

  await ana.goto('/');
  await expect(ana.getByText('Axe M3')).toBeVisible();
  await checkBothThemes(ana, 'home');
  await ana.goto(`${group}/activity`);
  await expect(ana.getByRole('link', { name: /recorded a/ }).first()).toBeVisible();
  await checkBothThemes(ana, 'activity');
  await ana.goto(`${group}/expenses/new`);
  await expect(ana.getByRole('button', { name: 'Save' })).toBeEnabled();
  await checkBothThemes(ana, 'new expense');

  await openGroup(ben, groupId);
  await ben.getByRole('link', { name: /Samgyup/ }).first().click();
  await ben.getByRole('link', { name: 'Dispute my share' }).click();
  await ben.getByLabel('Reason').fill('I skipped dessert');
  await checkBothThemes(ben, 'dispute form');
  await expect(ben.getByRole('button', { name: 'Dispute share' })).toBeEnabled();
  await ben.getByRole('button', { name: 'Dispute share' }).click();
  await expect(ben.getByText('Disputed by you')).toBeVisible();
  await checkBothThemes(ben, 'expense detail with a disputed share');

  await openGroup(ana, groupId);
  await ana.getByRole('link', { name: /Ben disputed their share/ }).click();
  await expect(ana.getByText('Disputed by Ben')).toBeVisible();
  await ana.getByRole('link', { name: 'Edit expense' }).click();
  await expect(ana.getByRole('button', { name: 'Save' })).toBeEnabled();
  await checkBothThemes(ana, 'edit expense with a dispute notice');
});
