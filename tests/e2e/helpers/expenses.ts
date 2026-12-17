import { expect, type Page } from '@playwright/test';

export type ExpenseOpts = {
  description: string;
  amount: string;
  mode: 'equal' | 'exact' | 'iou';
  payer?: string;
  participants?: string[];
  exact?: Record<string, string>;
  debtor?: string;
};

const MODE_LABEL = {
  equal: 'Split equally',
  exact: 'Exact',
  iou: 'One owes',
} as const;

/** Matches a member's name as the form shows it ("Ana (you)" for the viewer). */
export function memberName(name: string): RegExp {
  return new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(you\\))?$`);
}

async function pick(page: Page, label: string, name: string) {
  const select = page.getByLabel(label, { exact: true });
  const option = select.locator('option').filter({ hasText: memberName(name) });
  await select.selectOption({ label: (await option.textContent())!.trim() });
}

export function groupIdFrom(page: Page): string {
  return new URL(page.url()).pathname.split('/')[2];
}

/** Opens the add-expense form and fills it in, without saving. */
export async function fillExpense(page: Page, groupId: string, opts: ExpenseOpts): Promise<void> {
  await page.goto(`/groups/${groupId}/expenses/new`);
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
  await page.getByLabel('What was it for?').fill(opts.description);
  await page.getByLabel('Amount', { exact: true }).fill(opts.amount);
  if (opts.payer) await pick(page, 'Paid by', opts.payer);
  await page.getByText(MODE_LABEL[opts.mode], { exact: true }).click();
  if (opts.mode === 'equal' && opts.participants) {
    for (const box of await page.getByRole('checkbox').all()) {
      const name = (await box.getAttribute('aria-label')) ?? '';
      await box.setChecked(opts.participants.some((p) => memberName(p).test(name)));
    }
  }
  if (opts.mode === 'exact' && opts.exact) {
    for (const [name, amount] of Object.entries(opts.exact)) {
      await page.getByRole('textbox', { name: memberName(name) }).fill(amount);
    }
  }
  if (opts.mode === 'iou' && opts.debtor) await pick(page, 'Who owes?', opts.debtor);
}

export async function addExpense(page: Page, groupId: string, opts: ExpenseOpts): Promise<void> {
  await fillExpense(page, groupId, opts);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
}

export async function addPlaceholder(page: Page, name: string): Promise<void> {
  const add = page.getByRole('button', { name: 'Add' });
  await expect(add).toBeEnabled();
  await page.getByLabel('Name').fill(name);
  await add.click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
}
