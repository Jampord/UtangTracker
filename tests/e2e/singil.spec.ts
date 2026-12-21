import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { addExpense, groupIdFrom } from './helpers/expenses';
import { createGroupWithPlaceholder } from './helpers/groups';
import { openGroup, setupPair } from './helpers/payments';

const MESSAGE = /^Hi Ben! Singil lang 😅 You owe me ₱150 for Samgyup in .+\. Details: http:\/\/localhost:3100\/groups\/[0-9a-f-]+$/;
test.describe.configure({ timeout: 180_000 });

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

test.describe('several groups', () => {
  test('home Singil opens a menu and copies the picked group message', async ({ browser }) => {
    test.setTimeout(300_000);
    const { ana, ben } = await setupPair(browser, 'Samgyup Night');
    const link = await createGroupWithPlaceholder(ana, 'Hotpot Club', 'Ben');
    const secondId = groupIdFrom(ana);
    await ben.goto(link);
    const claim = ben.getByRole('button', { name: 'Ben' });
    await expect(claim).toBeEnabled();
    await claim.click();
    await expect(ben.getByText('Ben (you)')).toBeVisible();
    await addExpense(ana, secondId, { description: 'Hotpot', amount: '200', mode: 'equal' });

    await ana.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await ana.goto('/');
    await ana.getByRole('button', { name: 'Singil: send reminder to Ben' }).click();
    await expect(ana.getByText('Remind Ben about')).toBeVisible();
    await expect(ana.getByRole('menuitem', { name: 'Samgyup Night' })).toBeVisible();
    await ana.getByRole('menuitem', { name: 'Hotpot Club' }).click();
    await expect(ana.getByText(COPIED)).toBeVisible();
    const text = await ana.evaluate(() => navigator.clipboard.readText());
    expect(text).toMatch(/^Hi Ben! Singil lang 😅 You owe me ₱100 for Hotpot in .+\. Details: /);
    expect(text).toContain(`/groups/${secondId}`);
  });
});

test.describe('share sheet', () => {
  type Win = { __shared: unknown[]; __shareMode: 'ok' | 'abort' | 'fail' };

  async function setup(browser: Browser) {
    const { ana, groupId } = await setupPair(browser, 'Samgyup Night');
    await ana.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await ana.addInitScript(() => {
      const w = window as unknown as Win;
      w.__shared = [];
      w.__shareMode = 'ok';
      navigator.share = async (data) => {
        w.__shared.push(data);
        if (w.__shareMode === 'abort') throw new DOMException('cancelled', 'AbortError');
        if (w.__shareMode === 'fail') throw new DOMException('nope', 'NotAllowedError');
      };
    });
    await openGroup(ana, groupId);
    await ana.evaluate(() => navigator.clipboard.writeText('sentinel'));
    return ana;
  }
  const singil = (page: Page) => page.getByRole('button', { name: 'Singil: send reminder to Ben' });

  test('shares { text } and shows no toast', async ({ browser }) => {
    const ana = await setup(browser);
    await singil(ana).click();
    await expect.poll(() => ana.evaluate(() => (window as unknown as Win).__shared.length)).toBe(1);
    const shared = (await ana.evaluate(() => (window as unknown as Win).__shared[0])) as Record<string, unknown>;
    expect(Object.keys(shared)).toEqual(['text']);
    expect(shared.text).toMatch(MESSAGE);
    await expect(ana.getByText(COPIED)).toHaveCount(0);
    expect(await ana.evaluate(() => navigator.clipboard.readText())).toBe('sentinel');
  });

  test('AbortError is ignored', async ({ browser }) => {
    const ana = await setup(browser);
    await ana.evaluate(() => ((window as unknown as Win).__shareMode = 'abort'));
    await singil(ana).click();
    await expect.poll(() => ana.evaluate(() => (window as unknown as Win).__shared.length)).toBe(1);
    await ana.waitForTimeout(500);
    await expect(ana.getByText(COPIED)).toHaveCount(0);
    expect(await ana.evaluate(() => navigator.clipboard.readText())).toBe('sentinel');
  });

  test('another failure falls back to the clipboard', async ({ browser }) => {
    const ana = await setup(browser);
    await ana.evaluate(() => ((window as unknown as Win).__shareMode = 'fail'));
    await singil(ana).click();
    await expect(ana.getByText(COPIED)).toBeVisible();
    expect(await ana.evaluate(() => navigator.clipboard.readText())).toMatch(MESSAGE);
  });

  test('a clipboard failure shows an error toast', async ({ browser }) => {
    const ana = await setup(browser);
    await ana.evaluate(() => {
      (window as unknown as Win).__shareMode = 'fail';
      navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
    });
    await singil(ana).click();
    await expect(ana.getByText('Could not copy the reminder')).toBeVisible();
  });
});

test.describe('360 px', () => {
  async function expectFits(page: Page, singil: Locator, others: Locator[], amount: Locator) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const boxes = [];
    for (const l of [singil, ...others]) {
      const b = await l.boundingBox();
      expect(b).not.toBeNull();
      expect(b!.x).toBeGreaterThanOrEqual(0);
      expect(b!.x + b!.width).toBeLessThanOrEqual(360);
      boxes.push(b!);
    }
    const a = (await amount.boundingBox())!;
    for (const b of boxes) {
      const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlap).toBe(false);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [p, q] = [boxes[i], boxes[j]];
        expect(p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height).toBe(false);
      }
  }

  test('group page and home fit', async ({ browser }) => {
    const { ana, groupId } = await setupPair(browser, 'Samgyup Night');
    await ana.setViewportSize({ width: 360, height: 800 });
    await openGroup(ana, groupId);
    const singil = ana.getByRole('button', { name: 'Singil: send reminder to Ben' });
    await expect(singil).toBeVisible();
    await expectFits(ana, singil, [ana.getByRole('link', { name: 'Record payment' })], ana.getByText('₱150.00').first());
    if (process.env.SINGIL_SHOTS) await ana.screenshot({ path: `${process.env.SINGIL_SHOTS}/group-360.png` });

    await ana.goto('/');
    await expect(singil).toBeVisible();
    await expectFits(ana, singil, [], ana.getByText('₱150.00').first());
    if (process.env.SINGIL_SHOTS) await ana.screenshot({ path: `${process.env.SINGIL_SHOTS}/home-360.png` });
  });
});
