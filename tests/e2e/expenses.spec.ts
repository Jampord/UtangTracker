import { expect, test, type Page } from '@playwright/test';
import { confirmInDialog } from './helpers/confirm';
import { signIn, uniqueEmail } from './helpers/auth';
import { addExpense, addPlaceholder, fillExpense, groupIdFrom } from './helpers/expenses';
import { formatShortDate, todayInManila } from '../../src/lib/dates';
import { createGroupWithPlaceholder } from './helpers/groups';

async function setUp(page: Page): Promise<string> {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Barkada', 'Ben');
  await addPlaceholder(page, 'Cy');
  return groupIdFrom(page);
}

test('logs an equal split', async ({ page }) => {
  const groupId = await setUp(page);
  await addExpense(page, groupId, {
    description: 'Samgyup',
    amount: '300',
    mode: 'equal',
  });
  await expect(page.getByText('Expense added')).toBeVisible();
  await expect(page.getByText('Ana paid ₱300.00')).toBeVisible();
  await expect(page.getByText('You lent ₱200.00')).toBeVisible();
});

test('logs an IOU', async ({ page }) => {
  const groupId = await setUp(page);
  await fillExpense(page, groupId, {
    description: 'Lunch',
    amount: '500',
    mode: 'iou',
    debtor: 'Ben',
  });
  await expect(page.getByText('Ben will owe you ₱500.00.')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(page.getByText('You lent ₱500.00')).toBeVisible();
});

test('exact amounts must add up', async ({ page }) => {
  const groupId = await setUp(page);
  await fillExpense(page, groupId, {
    description: 'Hotel deposit',
    amount: '1,000',
    mode: 'exact',
    exact: { Ben: '600', Cy: '300' },
  });
  await expect(page.getByText('Left to assign: ₱100.00')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('The amounts add up to ₱900.00, but the total is ₱1,000.00.')).toBeVisible();
  await page.getByRole('textbox', { name: 'Cy' }).fill('400');
  await expect(page.getByText('Left to assign')).toBeHidden();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(page.getByText('You lent ₱1,000.00')).toBeVisible();
});

test('warns about a duplicate', async ({ page }) => {
  const groupId = await setUp(page);
  const samgyup = {
    description: 'Samgyup',
    amount: '300',
    mode: 'equal',
  } as const;
  await addExpense(page, groupId, samgyup);
  await fillExpense(page, groupId, samgyup);
  const save = page.getByRole('button', { name: 'Save' });
  await save.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText(/Same thing\?/);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();

  const other = await page.context().newPage();
  await other.goto(`/groups/${groupId}`);
  await expect(other.getByText('Ana paid ₱300.00')).toHaveCount(1);
  await other.close();

  await save.click();
  await dialog.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(page.getByText('Ana paid ₱300.00')).toHaveCount(2);
});

test('rejects a bad amount', async ({ page }) => {
  const groupId = await setUp(page);
  await fillExpense(page, groupId, {
    description: 'Snacks',
    amount: '1.234',
    mode: 'equal',
  });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter an amount, like 1,250.50.')).toBeVisible();
});

test('edits an expense', async ({ page }) => {
  const groupId = await setUp(page);
  await addExpense(page, groupId, {
    description: 'Samgyup',
    amount: '300',
    mode: 'equal',
  });
  await page.getByRole('link', { name: /Samgyup/ }).click();
  await expect(page.getByRole('heading', { name: 'Samgyup' })).toBeVisible();
  await page.getByRole('link', { name: 'Edit expense' }).click();
  await expect(page.getByRole('heading', { name: 'Edit expense' })).toBeVisible();
  const amount = page.getByLabel('Amount', { exact: true });
  await expect(amount).toHaveValue('300.00');
  const save = page.getByRole('button', { name: 'Save' });
  await expect(save).toBeEnabled();
  await amount.fill('450');
  await save.click();
  await expect(page.getByRole('heading', { name: 'Samgyup' })).toBeVisible();
  await expect(page.getByText('₱450.00').first()).toBeVisible();
  await expect(page.getByText('Expense updated')).toBeVisible();

  await page.getByRole('link', { name: 'Edit expense' }).click();
  await expect(amount).toHaveValue('450.00');
  await amount.fill('1250');
  await amount.blur();
  await expect(amount).toHaveValue('1,250.00');
});

test('editing an expense says who left the group', async ({ page }) => {
  const groupId = await setUp(page);
  await addExpense(page, groupId, { description: 'Dinner', amount: '300', mode: 'equal', participants: ['Ana', 'Cy'] });
  await addExpense(page, groupId, { description: 'Lunch', amount: '150', mode: 'iou', payer: 'Cy', debtor: 'Ana' });
  await page.goto(`/groups/${groupId}/settings`);
  const remove = page.getByRole('button', { name: 'Remove Cy' });
  await expect(remove).toBeEnabled();
  await remove.click();
  await confirmInDialog(page, 'Remove');
  await expect(page.getByText('Removed Cy')).toBeVisible();

  await page.goto(`/groups/${groupId}`);
  await page.getByRole('link', { name: /Dinner/ }).click();
  await page.getByRole('link', { name: 'Edit expense' }).click();
  await expect(
    page.getByText("Cy left the group, so they can't be on this expense anymore. Check the split before saving."),
  ).toBeVisible();
});

test("date fields show the app's format", async ({ page }) => {
  const groupId = await setUp(page);
  await page.goto(`/groups/${groupId}/expenses/new`);
  const today = todayInManila();
  await expect(page.getByText(formatShortDate(today, today), { exact: true })).toBeVisible();
  await expect(page.getByText('None', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear due date' })).toHaveCount(0);
});

test('picking and clearing a due date', async ({ page }) => {
  const groupId = await setUp(page);
  await fillExpense(page, groupId, { description: 'Rent share', amount: '900', mode: 'equal' });
  const due = page.getByLabel('Due date (optional)');
  const year = todayInManila().slice(0, 4);
  await due.fill(`${year}-12-25`);
  await expect(page.getByText('Dec 25', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear due date' }).click();
  await expect(page.getByText('None', { exact: true })).toBeVisible();
  await expect(due).toHaveValue('');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await page.getByRole('link', { name: /Rent share/ }).click();
  await expect(page.getByRole('heading', { name: 'Rent share' })).toBeVisible();
  await expect(page.getByText(/Due /)).toHaveCount(0);
});

test('Clear keeps focus on the due date input', async ({ page }) => {
  const groupId = await setUp(page);
  await page.goto(`/groups/${groupId}/expenses/new`);
  const due = page.getByLabel('Due date (optional)');
  await due.fill(`${todayInManila().slice(0, 4)}-12-25`);
  await page.getByRole('button', { name: 'Clear due date' }).click();
  await expect(due).toBeFocused();
});

test('a due date in another year shows its year', async ({ page }) => {
  const groupId = await setUp(page);
  await page.goto(`/groups/${groupId}/expenses/new`);
  const nextYear = Number(todayInManila().slice(0, 4)) + 1;
  await page.getByLabel('Due date (optional)').fill(`${nextYear}-01-02`);
  await expect(page.getByText(`Jan 2, ${nextYear}`, { exact: true })).toBeVisible();
});

test('date errors sit under their field and are linked to it', async ({ page }) => {
  const groupId = await setUp(page);
  await page.goto(`/groups/${groupId}/expenses/new`);
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
  const today = todayInManila();
  const date = page.getByLabel('Date', { exact: true });
  const due = page.getByLabel('Due date (optional)');
  await due.fill(`${today.slice(0, 4)}-01-02`);
  await date.fill(`${today.slice(0, 4)}-12-30`);
  await page.getByRole('button', { name: 'Save' }).click();
  const dueError = page.locator('#expense-due-error');
  await expect(dueError).toHaveText("The due date can't be before the expense date.");
  await expect(due).toHaveAttribute('aria-describedby', 'expense-due-error');
  await expect(date).not.toHaveAttribute('aria-describedby', /.+/);
  const field = page.locator('div.min-w-0').filter({ has: due });
  await expect(field.locator('#expense-due-error')).toBeVisible();
  await date.fill('');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(date).toHaveAttribute('aria-describedby', 'expense-date-error');
  await expect(page.locator('#expense-date-error')).toBeVisible();
});
