import { expect, type Page } from '@playwright/test';

/** Clicks the named button in the open confirmation dialog and waits for it to close. */
export async function confirmInDialog(page: Page, actionLabel: string): Promise<void> {
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: actionLabel, exact: true }).click();
  await expect(dialog).toBeHidden();
}
