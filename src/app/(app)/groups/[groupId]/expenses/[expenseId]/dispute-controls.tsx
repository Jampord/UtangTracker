'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { FlagOff } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { flashToast } from '@/components/flash';
import { FieldError } from '@/components/form-bits';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { disputeShareAction, withdrawDisputeAction } from '@/features/expenses/dispute-actions';
import { useHydrated } from '@/lib/use-hydrated';

const MAX_REASON = 140;

export function DisputeForm({ groupId, expenseId }: { groupId: string; expenseId: string }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();
  const length = [...reason].length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await disputeShareAction(groupId, expenseId, reason);
      if (!result.ok) {
        setError(result.error);
        setSubmitting(false);
        return;
      }
      flashToast('Share disputed');
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${groupId}/expenses/${expenseId}`);
    } catch {
      toast.error('Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-6" noValidate>
      <div>
        <Label htmlFor="dispute-reason" className="mb-2">
          Reason
        </Label>
        <textarea
          id="dispute-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          aria-invalid={length > MAX_REASON ? true : undefined}
          className="w-full min-w-0 resize-none rounded-control border border-input bg-card px-3.5 py-3 text-[17px] outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_var(--halo)] aria-invalid:border-owe"
        />
        <p className="mt-1.5 text-right text-[13px] text-muted-foreground tabular-nums">
          {length} of {MAX_REASON}
        </p>
        {error && <FieldError>{error}</FieldError>}
      </div>
      <ActionBar>
        <Button type="submit" className="w-full" disabled={!hydrated || submitting || !reason.trim()}>
          Dispute share
        </Button>
      </ActionBar>
    </form>
  );
}

/** Just the button; the page puts it in an action bar so it can share one with other actions. */
export function WithdrawDisputeButton({ groupId, expenseId }: { groupId: string; expenseId: string }) {
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();

  async function withdraw() {
    setBusy(true);
    try {
      const result = await withdrawDisputeAction(groupId, expenseId);
      if (!result.ok) {
        toast.error(result.error);
        setBusy(false);
        return;
      }
      flashToast('Dispute withdrawn');
      window.location.reload();
    } catch {
      toast.error('Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="secondary" className="w-full" disabled={!hydrated || busy} onClick={withdraw}>
      <FlagOff aria-hidden />
      Withdraw dispute
    </Button>
  );
}
