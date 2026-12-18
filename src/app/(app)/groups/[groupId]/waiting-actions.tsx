'use client';

import { Button } from '@/components/ui/button';
import { confirmPaymentAction, rejectPaymentAction } from '@/features/payments/actions';
import { useHydrated } from '@/lib/use-hydrated';
import { usePaymentAction } from './payments/[paymentId]/payment-actions';

/** Confirm / Not received for one pending payment, in the Waiting for you panel. */
export function WaitingPaymentActions({ groupId, paymentId }: { groupId: string; paymentId: string }) {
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
  const off = !hydrated || confirm.busy || reject.busy;
  return (
    <div className="flex gap-2">
      <Button type="button" size="sm" className="flex-1 text-[15px]" disabled={off} onClick={confirm.go}>
        Confirm
      </Button>
      <Button type="button" size="sm" variant="secondary" className="flex-1" disabled={off} onClick={reject.go}>
        Not received
      </Button>
    </div>
  );
}
