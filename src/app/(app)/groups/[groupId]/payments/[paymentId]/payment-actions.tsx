'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { CircleX, Undo2 } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { ConfirmDialog, type ConfirmCopy } from '@/components/confirm-dialog';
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
  recipient: string;
  undoPrompt: string;
};

/** Runs a payment action, then reloads this page with a toast so it shows the new state. */
export function usePaymentAction<C extends ConfirmCopy | undefined = undefined>(
  groupId: string,
  paymentId: string,
  run: (groupId: string, paymentId: string) => Promise<ActionResult<null>>,
  toastText: { message: string; description?: string },
  confirm?: C,
  onDone: () => void = () => window.location.reload(),
) {
  const [busy, setBusy] = useState(false);
  async function go(): Promise<boolean> {
    setBusy(true);
    try {
      const result = await run(groupId, paymentId);
      if (!result.ok) {
        toast.error(result.error);
        setBusy(false);
        return true;
      }
      flashToast(toastText.message, toastText.description);
      onDone();
      return true;
    } catch {
      toast.error('Something went wrong. Try again.');
      setBusy(false);
      return false;
    }
  }
  const dialog = (confirm ? { ...confirm, onConfirm: go } : undefined) as C extends ConfirmCopy
    ? ConfirmCopy & { onConfirm: () => Promise<boolean> }
    : undefined;
  return { busy, go, dialog };
}

export function PaymentActions({ groupId, paymentId, can, recipient, undoPrompt }: Props) {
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
    {
      title: 'Mark this payment as not received?',
      description: "It won't count toward balances.",
      actionLabel: 'Not received',
      destructive: true,
    },
  );
  const cancel = usePaymentAction(
    groupId,
    paymentId,
    cancelPaymentAction,
    { message: 'Payment cancelled' },
    {
      title: 'Cancel this payment?',
      description: `${recipient} won't be asked to confirm it.`,
      actionLabel: 'Cancel payment',
      dismissLabel: 'Keep it',
      destructive: true,
    },
  );
  const undo = usePaymentAction(
    groupId,
    paymentId,
    undoPaymentAction,
    { message: 'Payment undone' },
    {
      title: 'Undo this payment?',
      description: undoPrompt.replace(/^Undo this payment\? /, ''),
      actionLabel: 'Undo payment',
      destructive: true,
    },
  );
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
        <ConfirmDialog
          {...reject.dialog}
          trigger={
            <Button type="button" variant="destructive" className="mx-auto" disabled={off}>
              Not received
            </Button>
          }
        />
      )}
      {can.cancel && (
        <ConfirmDialog
          {...cancel.dialog}
          trigger={
            <Button type="button" variant="secondary" className="w-full text-owe" disabled={off}>
              <CircleX aria-hidden />
              Cancel payment
            </Button>
          }
        />
      )}
      {can.undo && (
        <ConfirmDialog
          {...undo.dialog}
          trigger={
            <Button type="button" variant="secondary" className="w-full" disabled={off}>
              <Undo2 aria-hidden />
              Undo payment
            </Button>
          }
        />
      )}
    </ActionBar>
  );
}
