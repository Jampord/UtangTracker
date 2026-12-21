import { expect, test, type Page } from '@playwright/test';
import { confirmInDialog } from './helpers/confirm';
import { signIn, uniqueEmail } from './helpers/auth';
import { addExpense, addPlaceholder, groupIdFrom } from './helpers/expenses';
import { createGroupWithPlaceholder } from './helpers/groups';

test.describe.configure({ mode: 'serial' });

let page: Page;
let groupId: string;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Barkada', 'Ben');
  await addPlaceholder(page, 'Cy');
  groupId = groupIdFrom(page);
});

test.afterAll(async () => {
  await page.close();
});

async function deleteExpense(description: string) {
  await page
    .getByRole('link', { name: new RegExp(description) })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: description })).toBeVisible();
  const remove = page.getByRole('button', { name: 'Delete expense' });
  await expect(remove).toBeEnabled();
  await remove.click();
  await confirmInDialog(page, 'Delete');
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(page.getByText('Expense deleted')).toBeVisible();
}

test('balances follow expenses', async () => {
  await addExpense(page, groupId, { description: 'Samgyup', amount: '300', mode: 'equal' });
  await expect(page.getByText(/^Ben owes you\s*₱100\.00$/)).toBeVisible();
  await expect(page.getByText(/^Cy owes you\s*₱100\.00$/)).toBeVisible();
  const everyone = page.getByRole('button', { name: /Everyone's balances/ });
  await expect(everyone).toHaveAttribute('aria-expanded', 'false');

  await addExpense(page, groupId, {
    description: 'Taxi',
    amount: '100',
    mode: 'iou',
    payer: 'Ben',
    debtor: 'Ana',
  });
  await expect(page.getByText(/^Cy owes you\s*₱100\.00$/)).toBeVisible();
  await expect(page.getByText(/Ben owes you/)).toHaveCount(0);
  await everyone.click();
  await expect(everyone).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/^Cy owes Ana\s*₱100\.00$/)).toBeVisible();
  await expect(page.getByText(/Ben owes Ana|Ana owes Ben/)).toHaveCount(0);
});

test('settled up after deleting', async () => {
  await deleteExpense('Samgyup');
  await deleteExpense('Taxi');
  await expect(page.getByText('Walang utang! 🎉')).toBeVisible();
  await expect(page.getByText("You're all settled up")).toBeVisible();
  await expect(page.getByRole('button', { name: /Everyone's balances/ })).toHaveCount(0);
  await expect(page.getByText('No expenses yet. Add the first one.')).toBeVisible();
});

test('activity shows the history', async () => {
  await page.getByRole('link', { name: 'See activity' }).click();
  await expect(page.getByRole('heading', { name: 'Activity' })).toBeVisible();
  await expect(page.getByText('Ana added Samgyup (₱300.00)')).toBeVisible();
  await expect(page.getByText('Ana deleted Samgyup (₱300.00)')).toBeVisible();
  await expect(page.getByText('Ana created the group')).toBeVisible();
});

test('all expenses are grouped by month', async () => {
  await addExpense(page, groupId, { description: 'Lunch', amount: '90', mode: 'equal' });
  await page.getByRole('link', { name: 'See all' }).click();
  await expect(page.getByRole('heading', { name: 'All expenses' })).toBeVisible();
  const month = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(new Date());
  await expect(page.getByRole('heading', { name: month })).toBeVisible();
  // The group page stays mounted, hidden, after a client-side navigation.
  await expect(page.getByText('Ana paid ₱90.00').filter({ visible: true })).toBeVisible();
});

test('home shows where you stand', async ({ browser }) => {
  const ana = await browser.newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(ana, 'Barkada', 'Ben');
  await addPlaceholder(ana, 'Cy');
  const id = groupIdFrom(ana);
  await ana.goto('/');
  await expect(ana.getByText('Walang utang! 🎉')).toBeVisible();
  await expect(ana.getByText('Settled up', { exact: true })).toBeVisible();
  await addExpense(ana, id, { description: 'Samgyup', amount: '300', mode: 'equal' });
  await ana.goto('/');
  await expect(ana.getByText("You're owed ₱200.00")).toBeVisible();
  await expect(ana.getByText('Walang utang! 🎉')).toHaveCount(0);
  await ana.close();
});
