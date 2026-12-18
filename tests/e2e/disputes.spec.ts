import { expect, test } from '@playwright/test';
import { openGroup, setupPair } from './helpers/payments';

test('dispute and withdraw', async ({ browser }) => {
  test.slow();
  const { ana, ben, groupId } = await setupPair(browser, 'Dispute and withdraw');

  await openGroup(ben, groupId);
  await ben.getByRole('link', { name: /Samgyup/ }).first().click();
  await ben.getByRole('link', { name: 'Dispute my share' }).click();
  await expect(ben.getByRole('heading', { name: 'Dispute my share' })).toBeVisible();
  const send = ben.getByRole('button', { name: 'Dispute share' });
  await ben.getByLabel('Reason').fill('I skipped dessert');
  await expect(send).toBeEnabled();
  await send.click();
  await expect(ben.getByText('Share disputed')).toBeVisible();
  await expect(ben.getByText('Disputed by you')).toBeVisible();
  await expect(ben.getByText('“I skipped dessert”')).toBeVisible();

  await openGroup(ana, groupId);
  await expect(ana.getByText(/^Ben owes you/)).toHaveCount(0);
  await expect(ana.getByRole('heading', { name: 'Waiting for you' })).toBeVisible();
  await expect(ana.getByText('Ben disputed their share')).toBeVisible();
  await expect(ana.getByText('Samgyup: “I skipped dessert”')).toBeVisible();
  await ana.goto('/');
  await expect(ana.getByText('1 waiting for you')).toBeVisible();

  await ben.getByRole('button', { name: 'Withdraw dispute' }).click();
  await expect(ben.getByText('Dispute withdrawn')).toBeVisible();
  await expect(ben.getByText(/Disputed by/)).toHaveCount(0);

  await openGroup(ana, groupId);
  await expect(ana.getByText(/^Ben owes you\s*₱150\.00$/)).toBeVisible();
  await expect(ana.getByRole('heading', { name: 'Waiting for you' })).toHaveCount(0);
});

test('an edit clears the dispute', async ({ browser }) => {
  test.slow();
  const { ana, ben, groupId } = await setupPair(browser, 'Edit clears dispute');

  await openGroup(ben, groupId);
  await ben.getByRole('link', { name: /Samgyup/ }).first().click();
  await ben.getByRole('link', { name: 'Dispute my share' }).click();
  await ben.getByLabel('Reason').fill('I skipped dessert');
  await expect(ben.getByRole('button', { name: 'Dispute share' })).toBeEnabled();
  await ben.getByRole('button', { name: 'Dispute share' }).click();
  await expect(ben.getByText('Share disputed')).toBeVisible();

  await openGroup(ana, groupId);
  await ana.getByRole('link', { name: /Ben disputed their share/ }).click();
  await expect(ana.getByText('Disputed by Ben')).toBeVisible();
  await ana.getByRole('link', { name: 'Edit expense' }).click();
  await expect(ana.getByText('Ben disputed their share: “I skipped dessert”. Changing Ben\'s share clears the dispute.')).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Save' })).toBeEnabled();
  await ana.getByLabel('Amount', { exact: true }).fill('200');
  await ana.getByRole('button', { name: 'Save' }).click();
  await expect(ana).toHaveURL(new RegExp(`/groups/${groupId}/expenses/[0-9a-f-]+$`));
  await expect(ana.getByRole('heading', { name: 'Samgyup' })).toBeVisible();
  await expect(ana.getByText(/Disputed by/)).toHaveCount(0);
  await ana.goto(`/groups/${groupId}/activity`);
  await expect(ana.getByText("Ana's edit cleared Ben's dispute on Samgyup")).toBeVisible();
});
