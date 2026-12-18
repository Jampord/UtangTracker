import { expect, test } from '@playwright/test';
import { confirmInDialog } from './helpers/confirm';
import { signIn, uniqueEmail } from './helpers/auth';
import { addExpense, groupIdFrom } from './helpers/expenses';
import { createGroupWithPlaceholder } from './helpers/groups';

test('leave is blocked until settled', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Leavers', 'Ben');
  const groupId = groupIdFrom(page);
  await addExpense(page, groupId, { description: 'Taxi', amount: '100', mode: 'iou', payer: 'Ben', debtor: 'Ana' });

  const leave = page.getByRole('button', { name: 'Leave group' });
  await expect(leave).toBeEnabled();
  await leave.click();
  await expect(page.getByRole('alertdialog')).toContainText('Leave Leavers?');
  await expect(page.getByRole('alertdialog')).toContainText('You can rejoin later with the invite link.');
  await confirmInDialog(page, 'Leave group');
  await expect(page.getByText('Settle up first. You can leave once your balance in this group is ₱0.')).toBeVisible();

  await page.getByRole('link', { name: /Taxi/ }).click();
  const remove = page.getByRole('button', { name: 'Delete expense' });
  await expect(remove).toBeEnabled();
  await remove.click();
  await confirmInDialog(page, 'Delete');
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));

  await expect(leave).toBeEnabled();
  await leave.click();
  await confirmInDialog(page, 'Leave group');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('You left Leavers')).toBeVisible();
  await expect(page.getByText('No groups yet. Create one and invite your friends.')).toBeVisible();
});

test('admins remove a settled placeholder', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await createGroupWithPlaceholder(page, 'Removers', 'Ben');
  const groupId = groupIdFrom(page);
  await page.goto(`/groups/${groupId}/settings`);
  const remove = page.getByRole('button', { name: 'Remove Ben' });
  await expect(remove).toBeEnabled();
  await remove.click();
  await expect(page.getByRole('alertdialog')).toContainText('Remove Ben from the group?');
  await confirmInDialog(page, 'Remove');
  await expect(page.getByText('Removed Ben')).toBeVisible();
  await expect(remove).toHaveCount(0);
});
