'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { CircleX, Undo2 } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { flashToast } from '@/components/flash';
import { Button } from '@/components/ui/button';
import {
  cancelPaymentAction,
  confirmPaymentAction,
  rejectPaymentAction,
  undoPaymentAction,
} from '@/features/payments/actions';
import type { ActionResult } from '@/lib/action';
import { useHydrated } from '@/lib/use-hydrated';

type Props = {
  groupId: string;
  paymentId: string;
  can: { confirm: boolean; reject: boolean; cancel: boolean; undo: boolean };
  undoPrompt: string;
};

/** Runs a payment action, then reloads this page with a toast so it shows the new state. */
export function usePaymentAction(
  groupId: string,
  paymentId: string,
  run: (groupId: string, paymentId: string) => Promise<ActionResult<null>>,
  toastText: { message: string; description?: string },
  prompt?: string,
  onDone: () => void = () => window.location.reload(),
) {
  const [busy, setBusy] = useState(false);
  async function go() {
    if (prompt && !window.confirm(prompt)) return;
    setBusy(true);
    try {
      const result = await run(groupId, paymentId);
      if (!result.ok) {
        toast.error(result.error);
        setBusy(false);
        return;
      }
      flashToast(toastText.message, toastText.description);
      onDone();
    } catch {
      toast.error('Something went wrong. Try again.');
      setBusy(false);
    }
  }
  return { busy, go };
}

export function PaymentActions({ groupId, paymentId, can, undoPrompt }: Props) {
  const hydrated = useHydrated();
  const confirm = usePaymentAction(groupId, paymentId, confirmPaymentAction, {
    message: 'Bayad na! ✅',
    description: 'Payment confirmed',
  });
  const reject = usePaymentAction(
    groupId,
    paymentId,
    rejectPaymentAction,
    { message: 'Marked as not received' },
    "Mark this payment as not received? It won't count toward balances.",
  );
  const cancel = usePaymentAction(
    groupId,
    paymentId,
    cancelPaymentAction,
    { message: 'Payment cancelled' },
    'Cancel this payment?',
  );
  const undo = usePaymentAction(groupId, paymentId, undoPaymentAction, { message: 'Payment undone' }, undoPrompt);
  const busy = confirm.busy || reject.busy || cancel.busy || undo.busy;
  const off = !hydrated || busy;

  return (
    <ActionBar>
      {can.confirm && (
        <Button type="button" className="w-full" disabled={off} onClick={confirm.go}>
          Confirm payment
        </Button>
      )}
      {can.reject && (
        <Button type="button" variant="destructive" className="mx-auto" disabled={off} onClick={reject.go}>
          Not received
        </Button>
      )}
      {can.cancel && (
        <Button type="button" variant="secondary" className="w-full text-owe" disabled={off} onClick={cancel.go}>
          <CircleX aria-hidden />
          Cancel payment
        </Button>
      )}
      {can.undo && (
        <Button type="button" variant="secondary" className="w-full" disabled={off} onClick={undo.go}>
          <Undo2 aria-hidden />
          Undo payment
        </Button>
      )}
    </ActionBar>
  );
}
