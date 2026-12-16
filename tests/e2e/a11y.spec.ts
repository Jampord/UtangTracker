import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn, uniqueEmail } from './helpers/auth';
import { createGroupWithPlaceholder } from './helpers/groups';

async function expectNoSeriousViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious, label).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`no serious axe violations (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/sign-in');
    await expect(page.getByRole('button', { name: 'Send code' })).toBeEnabled();
    await expectNoSeriousViolations(page, 'sign-in');

    await signIn(page, uniqueEmail('ana'), { name: 'Ana' });
    await createGroupWithPlaceholder(page, 'Barkada', 'Ben');
    const groupPath = new URL(page.url()).pathname;
    await expectNoSeriousViolations(page, 'group');

    await page.goto('/');
    await expect(page.getByText('Barkada')).toBeVisible();
    await expectNoSeriousViolations(page, 'home');

    await page.goto(`${groupPath}/settings`);
    await expect(page.getByRole('heading', { name: 'Group settings' })).toBeVisible();
    await expectNoSeriousViolations(page, 'settings');
  });
}
