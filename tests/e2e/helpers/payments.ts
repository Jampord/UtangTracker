import path from 'node:path';
import { expect, type Browser, type Page } from '@playwright/test';
import { signIn, uniqueEmail } from './auth';
import { addExpense, groupIdFrom } from './expenses';
import { createGroupWithPlaceholder } from './groups';

export const RECEIPT_FIXTURE = path.resolve('tests/e2e/fixtures/receipt.png');

export type Pair = { ana: Page; ben: Page; groupId: string };

/** Ana and Ben (who claimed his placeholder) in two browser contexts; Ana paid 300 split equally with Ben. */
export async function setupPair(browser: Browser, groupName: string): Promise<Pair> {
  const ana = await (await browser.newContext()).newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  const link = await createGroupWithPlaceholder(ana, groupName, 'Ben');
  const groupId = groupIdFrom(ana);

  const ben = await (await browser.newContext()).newPage();
  await ben.goto(link);
  await expect(ben).toHaveURL(/\/sign-in/);
  await signIn(ben, uniqueEmail('ben'), { name: 'Ben' });
  const claim = ben.getByRole('button', { name: 'Ben' });
  await expect(claim).toBeEnabled();
  await claim.click();
  await expect(ben.getByText('Ben (you)')).toBeVisible();

  await addExpense(ana, groupId, { description: 'Samgyup', amount: '300', mode: 'equal' });
  return { ana, ben, groupId };
}

export async function openGroup(page: Page, groupId: string): Promise<void> {
  await page.goto(`/groups/${groupId}`);
  await expect(page.getByRole('heading', { name: 'Balances', includeHidden: true })).toBeAttached();
}

/** Taps Pay or Record payment on a balance row and waits for the form to be ready. */
export async function openPaymentForm(page: Page, linkName: 'Pay' | 'Record payment'): Promise<void> {
  await page.getByRole('link', { name: linkName, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Record payment' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record payment' })).toBeEnabled();
}

export async function submitPayment(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Record payment' }).click();
}
