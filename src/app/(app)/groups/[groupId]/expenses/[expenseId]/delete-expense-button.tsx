'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { flashToast } from '@/components/flash';
import { Button } from '@/components/ui/button';
import { deleteExpenseAction } from '@/features/expenses/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function DeleteExpenseButton({ groupId, expenseId }: { groupId: string; expenseId: string }) {
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();

  async function remove() {
    if (!window.confirm('Delete this expense? It will be removed from balances.')) return;
    setSubmitting(true);
    try {
      const result = await deleteExpenseAction(groupId, expenseId);
      if (!result.ok) {
        toast.error(result.error);
        setSubmitting(false);
        return;
      }
      flashToast('Expense deleted');
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${groupId}`);
    } catch {
      toast.error('Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <Button
      type="button"
      variant="destructive"
      className="mx-auto"
      disabled={!hydrated || submitting}
      onClick={remove}
    >
      <Trash2 aria-hidden />
      Delete expense
    </Button>
  );
}
