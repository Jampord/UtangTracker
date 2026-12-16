import { expect, type Page } from '@playwright/test';

export async function createGroupWithPlaceholder(
  page: Page,
  groupName: string,
  placeholder: string,
): Promise<string> {
  await page.goto('/groups/new');
  const create = page.getByRole('button', { name: 'Create group' });
  await expect(create).toBeEnabled();
  await page.getByLabel('Group name').fill(groupName);
  await create.click();
  await expect(page.getByRole('heading', { name: groupName })).toBeVisible();
  const add = page.getByRole('button', { name: 'Add' });
  await expect(add).toBeEnabled();
  await page.getByLabel('Name').fill(placeholder);
  await add.click();
  await expect(page.getByText('Not joined yet')).toBeVisible();
  const link = (await page.getByTestId('invite-link').textContent())?.trim();
  if (!link) throw new Error('invite link not found');
  return link;
}
