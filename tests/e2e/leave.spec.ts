import { expect, test } from '@playwright/test';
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
  page.once('dialog', (d) => {
    expect(d.message()).toBe('Leave Leavers? You can rejoin later with the invite link.');
    void d.accept();
  });
  await leave.click();
  await expect(page.getByText('Settle up first. You can leave once your balance in this group is ₱0.')).toBeVisible();

  await page.getByRole('link', { name: /Taxi/ }).click();
  const remove = page.getByRole('button', { name: 'Delete expense' });
  await expect(remove).toBeEnabled();
  page.once('dialog', (d) => void d.accept());
  await remove.click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));

  await expect(leave).toBeEnabled();
  page.once('dialog', (d) => void d.accept());
  await leave.click();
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
  page.once('dialog', (d) => {
    expect(d.message()).toBe('Remove Ben from the group?');
    void d.accept();
  });
  await remove.click();
  await expect(page.getByText('Removed Ben')).toBeVisible();
  await expect(remove).toHaveCount(0);
});
