import { expect, test } from '@playwright/test';
import { confirmInDialog } from './helpers/confirm';
import { signIn, uniqueEmail } from './helpers/auth';
import { createGroupWithPlaceholder } from './helpers/groups';

test('a friend claims their placeholder from the invite link', async ({ browser }) => {
  const ana = await browser.newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  const link = await createGroupWithPlaceholder(ana, 'Barkada 2016', 'Ben');

  const ben = await (await browser.newContext()).newPage();
  await ben.goto(link);
  await expect(ben).toHaveURL(/\/sign-in/);
  await signIn(ben, uniqueEmail('ben'), { name: 'Benjie' });
  await expect(ben.getByRole('heading', { name: 'Join Barkada 2016' })).toBeVisible();
  await expect(ben.getByText('Which one is you?')).toBeVisible();
  const claim = ben.getByRole('button', { name: 'Ben' });
  await expect(claim).toBeEnabled();
  await claim.click();
  await expect(ben.getByText('Ben (you)')).toBeVisible();
  await ben.goto(link);
  await expect(ben.getByRole('heading', { name: 'Barkada 2016' })).toBeVisible();
});

test('a friend joins as a new member when not on the list', async ({ browser }) => {
  const ana = await browser.newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  const link = await createGroupWithPlaceholder(ana, 'Office Gang', 'Ben');

  const cara = await (await browser.newContext()).newPage();
  await cara.goto(link);
  await expect(cara).toHaveURL(/\/sign-in/);
  await signIn(cara, uniqueEmail('cara'), { name: 'Cara' });
  const notListed = cara.getByRole('button', { name: "I'm not on the list" });
  await expect(notListed).toBeEnabled();
  await notListed.click();
  await expect(cara.getByLabel('Your name')).toHaveValue('Cara');
  await cara.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(cara.getByText('Cara (you)')).toBeVisible();
});

test('an old link stops working after the admin makes a new one', async ({ browser }) => {
  const ana = await browser.newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  const oldLink = await createGroupWithPlaceholder(ana, 'Old Link Crew', 'Ben');
  await ana.getByRole('link', { name: 'Settings' }).click();
  const regenerate = ana.getByRole('button', { name: 'Make a new invite link' });
  await expect(regenerate).toBeEnabled();
  await regenerate.click();
  await confirmInDialog(ana, 'Make new link');
  await expect(regenerate).toBeEnabled();

  const dan = await (await browser.newContext()).newPage();
  await dan.goto(oldLink);
  await expect(dan).toHaveURL(/\/sign-in/);
  await signIn(dan, uniqueEmail('dan'), { name: 'Dan' });
  await expect(
    dan.getByText('This invite link is no longer valid. Ask someone in the group for a new one.'),
  ).toBeVisible();
});

test('invite links preview the group without names', async ({ browser, request }) => {
  const ana = await browser.newPage();
  await signIn(ana, uniqueEmail('ana'), { name: 'Ana' });
  const link = await createGroupWithPlaceholder(ana, 'Barkada', 'Ben');
  const html = await (await request.get(link)).text();
  expect(html).toContain('<meta property="og:title" content="Join Barkada on May Utang Ako?"/>');
  expect(html).toContain('2 members already track who owes what here.');
  const invalid = await (await request.get('/join/not-a-real-token')).text();
  expect(invalid).toContain('<meta property="og:title" content="May Utang Ako?"/>');
});
