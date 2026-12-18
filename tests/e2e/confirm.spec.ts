import { expect, test } from '@playwright/test';
import { signIn, uniqueEmail } from './helpers/auth';
import { confirmInDialog } from './helpers/confirm';
import { addExpense, addPlaceholder, groupIdFrom } from './helpers/expenses';
import { createGroupWithPlaceholder } from './helpers/groups';

test('delete asks in an in-app dialog', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Dialogs', 'Ben');
  const groupId = groupIdFrom(page);
  await addExpense(page, groupId, { description: 'Taxi', amount: '100', mode: 'equal' });
  await page.getByRole('link', { name: /Taxi/ }).first().click();

  const remove = page.getByRole('button', { name: 'Delete expense' });
  await expect(remove).toBeEnabled();
  await remove.click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Delete this expense?');
  await expect(dialog).toContainText('It will be removed from balances.');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Taxi' })).toBeVisible();

  await remove.click();
  await confirmInDialog(page, 'Delete');
  await expect(page.getByText('Expense deleted')).toBeVisible();
});

test('no browser confirm anywhere', async ({ page }) => {
  page.on('dialog', () => {
    throw new Error('browser dialog');
  });
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Quiet Leave', 'Ben');
  const leave = page.getByRole('button', { name: 'Leave group' });
  await expect(leave).toBeEnabled();
  await leave.click();
  await confirmInDialog(page, 'Leave group');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('You left Quiet Leave')).toBeVisible();
});

test('adding a placeholder toasts', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Toasts', 'Ben');
  await addPlaceholder(page, 'Cy');
  await expect(page.getByText('Cy added')).toBeVisible();
});
