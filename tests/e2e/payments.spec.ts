import { expect, test } from '@playwright/test';
import { confirmInDialog } from './helpers/confirm';
import { signIn, uniqueEmail } from './helpers/auth';
import { addExpense, addPlaceholder, groupIdFrom } from './helpers/expenses';
import { createGroupWithPlaceholder } from './helpers/groups';
import { openGroup, openPaymentForm, RECEIPT_FIXTURE, setupPair, submitPayment } from './helpers/payments';

test('pay and confirm', async ({ browser }) => {
  const { ana, ben, groupId } = await setupPair(browser, 'Pay and confirm');

  await openGroup(ben, groupId);
  await expect(ben.getByText(/^You owe Ana\s*₱150\.00$/)).toBeVisible();
  await openPaymentForm(ben, 'Pay');
  const amount = ben.getByLabel('Amount', { exact: true });
  await expect(amount).toHaveValue('150.00');
  await amount.fill('50');
  await submitPayment(ben);
  await expect(ben).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(ben.getByText('Payment recorded')).toBeVisible();
  await expect(ben.getByText('₱50.00 waiting for Ana to confirm')).toBeVisible();

  await openGroup(ana, groupId);
  await expect(ana.getByRole('heading', { name: 'Waiting for you' })).toBeVisible();
  await ana.getByRole('link', { name: /Ben paid you/ }).first().click();
  await expect(ana).toHaveURL(/\/payments\/[0-9a-f-]+$/);
  await expect(ana.getByText('Waiting for you', { exact: true }).filter({ visible: true })).toBeVisible();
  const confirm = ana.getByRole('button', { name: 'Confirm payment' });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(ana.getByText('Bayad na! ✅')).toBeVisible();
  await expect(ana.getByText('Payment confirmed')).toBeVisible();
  await openGroup(ana, groupId);
  await expect(ana.getByText(/^Ben owes you\s*₱100\.00$/)).toBeVisible();

  await ana.goto(`/groups/${groupId}/activity`);
  await ana.getByRole('link', { name: /Ana confirmed Ben's ₱50\.00 payment/ }).click();
  await expect(ana).toHaveURL(new RegExp(`/groups/${groupId}/payments/[0-9a-f-]+$`));
  await expect(ana.getByText('Confirmed', { exact: true }).first()).toBeVisible();
});

test('not received', async ({ browser }) => {
  const { ana, ben, groupId } = await setupPair(browser, 'Not received');

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await submitPayment(ben);
  await expect(ben.getByText('₱150.00 waiting for Ana to confirm')).toBeVisible();

  await openGroup(ana, groupId);
  const reject = ana.getByRole('button', { name: 'Not received' });
  await expect(reject).toBeEnabled();
  await reject.click();
  await expect(ana.getByRole('alertdialog')).toContainText('Mark this payment as not received?');
  await expect(ana.getByRole('alertdialog')).toContainText("It won't count toward balances.");
  await confirmInDialog(ana, 'Not received');
  await expect(ana.getByText('Marked as not received')).toBeVisible();
  await openGroup(ana, groupId);
  await expect(ana.getByText(/^Ben owes you\s*₱150\.00$/)).toBeVisible();
  await expect(ana.getByRole('heading', { name: 'Waiting for you' })).toHaveCount(0);

  await openGroup(ben, groupId);
  await expect(ben.getByText(/waiting for Ana to confirm/)).toHaveCount(0);
  await expect(ben.getByText(/^You owe Ana\s*₱150\.00$/)).toBeVisible();
});

test('the recipient records a payment', async ({ browser }) => {
  const { ana, groupId } = await setupPair(browser, 'Recipient records');

  await openGroup(ana, groupId);
  await expect(ana.getByText(/^Ben owes you\s*₱150\.00$/)).toBeVisible();
  await openPaymentForm(ana, 'Record payment');
  await expect(ana.getByLabel('Amount', { exact: true })).toHaveValue('150.00');
  await submitPayment(ana);
  await expect(ana).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(ana.getByText('Walang utang! 🎉')).toBeVisible();
});

test('undo a confirmed payment', async ({ browser }) => {
  const { ana, ben, groupId } = await setupPair(browser, 'Undo');

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await ben.getByLabel('Amount', { exact: true }).fill('50');
  await submitPayment(ben);
  await expect(ben.getByText('₱50.00 waiting for Ana to confirm')).toBeVisible();

  await openGroup(ana, groupId);
  await ana.getByRole('link', { name: /Ben paid you/ }).first().click();
  const confirm = ana.getByRole('button', { name: 'Confirm payment' });
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(ana.getByText('Payment confirmed')).toBeVisible();

  const undo = ana.getByRole('button', { name: 'Undo payment' });
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(ana.getByRole('alertdialog')).toContainText('Undo this payment?');
  await expect(ana.getByRole('alertdialog')).toContainText('Ben will owe you ₱50.00 again.');
  await confirmInDialog(ana, 'Undo payment');
  await expect(ana.getByText('Payment undone')).toBeVisible();
  await openGroup(ana, groupId);
  await expect(ana.getByText(/^Ben owes you\s*₱150\.00$/)).toBeVisible();
});

test('the receipt is private to the group', async ({ browser }) => {
  const { ben, groupId } = await setupPair(browser, 'Receipts');

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await ben.getByLabel(/Screenshot/).setInputFiles(RECEIPT_FIXTURE);
  await submitPayment(ben);
  await expect(ben.getByText('Payment recorded')).toBeVisible();
  await ben.getByRole('link', { name: /You paid Ana/ }).click();
  const receipt = ben.getByRole('img', { name: 'Receipt' });
  await expect(receipt).toBeVisible();
  await expect.poll(() => receipt.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const src = await receipt.getAttribute('src');
  expect(src).toMatch(/\/receipt$/);
  const own = await ben.request.get(src!);
  expect(own.status()).toBe(200);
  expect(own.headers()['x-content-type-options']).toBe('nosniff');

  const cleo = await (await browser.newContext()).newPage();
  await signIn(cleo, uniqueEmail('cleo'), { name: 'Cleo' });
  const res = await cleo.goto(src!);
  expect(res?.status()).toBe(404);
  const malformed = await cleo.goto(src!.replace(/\/groups\/[^/]+\//, '/groups/not-a-uuid/'));
  expect(malformed?.status()).toBe(404);
});

test('typing more than is owed is stopped', async ({ browser }) => {
  const { ben, groupId } = await setupPair(browser, 'Too much');

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await ben.getByLabel('Amount', { exact: true }).fill('200');
  await expect(ben.getByText("More than what's owed. The most you can record is ₱150.00.")).toBeVisible();
  await submitPayment(ben);
  await expect(ben).toHaveURL(/\/payments\/new/);
});

test('paying a placeholder counts at once', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Placeholders', 'Ben');
  await addPlaceholder(page, 'Cy');
  const groupId = groupIdFrom(page);
  await addExpense(page, groupId, { description: 'Taxi', amount: '100', mode: 'iou', payer: 'Cy', debtor: 'Ana' });
  await expect(page.getByText(/^You owe Cy\s*₱100\.00$/)).toBeVisible();

  await openPaymentForm(page, 'Pay');
  await submitPayment(page);
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(page.getByText('Walang utang! 🎉')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Waiting for you' })).toHaveCount(0);
  await expect(page.getByText(/waiting for Cy to confirm/)).toHaveCount(0);
});

test('leaving waits for a pending payment', async ({ browser }) => {
  const { ana, ben, groupId } = await setupPair(browser, 'Leaving');

  await openGroup(ben, groupId);
  await openPaymentForm(ben, 'Pay');
  await submitPayment(ben);
  await expect(ben.getByText('₱150.00 waiting for Ana to confirm')).toBeVisible();

  await openGroup(ana, groupId);
  await ana.getByRole('link', { name: /Samgyup/ }).first().click();
  const remove = ana.getByRole('button', { name: 'Delete expense' });
  await expect(remove).toBeEnabled();
  await remove.click();
  await confirmInDialog(ana, 'Delete');
  await expect(ana).toHaveURL(new RegExp(`/groups/${groupId}$`));

  await openGroup(ben, groupId);
  const leave = ben.getByRole('button', { name: 'Leave group' });
  await expect(leave).toBeEnabled();
  await leave.click();
  await confirmInDialog(ben, 'Leave group');
  await expect(ben.getByText('You have a payment waiting to be confirmed or cancelled.')).toBeVisible();
});
