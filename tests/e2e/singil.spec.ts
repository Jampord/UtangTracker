import { expect, test } from '@playwright/test';
import { openGroup, setupPair } from './helpers/payments';

const MESSAGE = /^Hi Ben! Singil lang 😅 You owe me ₱150 for Samgyup in .+\. Details: http:\/\/localhost:3100\/groups\/[0-9a-f-]+$/;
const COPIED = 'Reminder copied. Paste it in Messenger.';

test('Ana reminds Ben from the group page', async ({ browser }) => {
  const { ana, groupId } = await setupPair(browser, 'Samgyup Night');
  await ana.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openGroup(ana, groupId);
  await ana.getByRole('button', { name: 'Singil: send reminder to Ben' }).click();
  await expect(ana.getByText(COPIED)).toBeVisible();
  expect(await ana.evaluate(() => navigator.clipboard.readText())).toMatch(MESSAGE);
});

test('Ben sees no Singil for what he owes', async ({ browser }) => {
  const { ben, groupId } = await setupPair(browser, 'Samgyup Night');
  await openGroup(ben, groupId);
  await expect(ben.getByRole('button', { name: /Singil/ })).toHaveCount(0);
});

test('home friend row reminds per group', async ({ browser }) => {
  const { ana } = await setupPair(browser, 'Samgyup Night');
  await ana.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await ana.goto('/');
  await ana.getByRole('button', { name: 'Singil: send reminder to Ben' }).click();
  await expect(ana.getByText(COPIED)).toBeVisible();
  expect(await ana.evaluate(() => navigator.clipboard.readText())).toMatch(MESSAGE);
});
