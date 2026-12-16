import { expect, test } from '@playwright/test';
import { signIn, uniqueEmail } from './helpers/auth';
import { createGroupWithPlaceholder } from './helpers/groups';

test('creates a group and adds a placeholder', async ({ page }) => {
  await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
  await expect(page.getByText('No groups yet. Create one and invite your friends.')).toBeVisible();
  await page.getByRole('link', { name: 'New group' }).click();
  const create = page.getByRole('button', { name: 'Create group' });
  await expect(create).toBeEnabled();
  await page.getByLabel('Group name').fill('Barkada 2016');
  await create.click();
  await expect(page.getByRole('heading', { name: 'Barkada 2016' })).toBeVisible();
  await expect(page.getByText('Ana (you)')).toBeVisible();
  await expect(page.getByTestId('invite-link')).toContainText('/join/');
  const add = page.getByRole('button', { name: 'Add' });
  await expect(add).toBeEnabled();
  await page.getByLabel('Name').fill('Ben');
  await add.click();
  await expect(page.getByText('Not joined yet')).toBeVisible();
  await page.getByLabel('Name').fill('ben');
  await add.click();
  await expect(page.getByText('Someone in this group is already called "Ben".')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('2 members')).toBeVisible();
});

test('non-admin gets 404 on settings', async ({ browser }) => {
  const ana = await browser.newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  const link = await createGroupWithPlaceholder(ana, 'Settings Crew', 'Ben');
  const groupPath = new URL(ana.url()).pathname;

  const ben = await (await browser.newContext()).newPage();
  await ben.goto(link);
  await expect(ben).toHaveURL(/\/sign-in/);
  await signIn(ben, uniqueEmail('ben'), { name: 'Benny' });
  const notListed = ben.getByRole('button', { name: "I'm not on the list" });
  await expect(notListed).toBeEnabled();
  await notListed.click();
  await ben.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(ben.getByText('Benny (you)')).toBeVisible();
  await ben.goto(`${groupPath}/settings`);
  await expect(ben.getByText('This page could not be found')).toBeVisible();
});
