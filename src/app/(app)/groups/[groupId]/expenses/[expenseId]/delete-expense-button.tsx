'use client';

import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { flashToast } from '@/components/flash';
import { Button } from '@/components/ui/button';
import { deleteExpenseAction } from '@/features/expenses/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function DeleteExpenseButton({ groupId, expenseId }: { groupId: string; expenseId: string }) {
  const hydrated = useHydrated();

  async function remove() {
    try {
      const result = await deleteExpenseAction(groupId, expenseId);
      if (!result.ok) {
        toast.error(result.error);
        return true;
      }
      flashToast('Expense deleted');
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${groupId}`);
      return true;
    } catch {
      toast.error('Something went wrong. Try again.');
      return false;
    }
  }

  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="destructive" className="mx-auto" disabled={!hydrated}>
          <Trash2 aria-hidden />
          Delete expense
        </Button>
      }
      title="Delete this expense?"
      description="It will be removed from balances."
      actionLabel="Delete"
      destructive
      onConfirm={remove}
    />
  );
}
