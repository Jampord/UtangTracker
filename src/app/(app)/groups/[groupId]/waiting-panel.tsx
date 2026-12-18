import Link from 'next/link';
import { Flag, ChevronRight } from 'lucide-react';
import { Amount } from '@/components/amount';
import { Avatar } from '@/components/avatar';
import { Panel } from '@/components/panel';
import type { WaitingItem } from '@/features/waiting/service';
import { WaitingPaymentActions } from './waiting-actions';

type PaymentItem = Extract<WaitingItem, { kind: 'confirm_payment' }>;
type DisputeItem = Extract<WaitingItem, { kind: 'dispute' }>;

/** Things waiting on the viewer: payments to confirm, then disputes to fix. */
export function WaitingPanel({
  groupId,
  items,
}: {
  groupId: string;
  items: WaitingItem[];
}) {
  const payments = items.filter((i): i is PaymentItem => i.kind === 'confirm_payment');
  const disputes = items.filter((i): i is DisputeItem => i.kind === 'dispute');
  if (payments.length + disputes.length === 0) return null;
  return (
    <Panel
      title="Waiting for you"
      action={
        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-card px-2 text-[13px] font-semibold tabular-nums">
          {payments.length + disputes.length}
        </span>
      }
    >
      {payments.map((p) => (
        <div key={p.paymentId} className="flex flex-col gap-2.5 px-4 py-3">
          <Link
            href={`/groups/${groupId}/payments/${p.paymentId}`}
            className="flex min-h-11 items-center justify-between gap-3 rounded-control"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Avatar id={p.fromMemberId} name={p.fromName} />
              <span className="truncate text-[15px] font-semibold">{p.fromName} paid you</span>
            </span>
            <Amount centavos={p.amountCentavos} currency={p.currency} size="row" />
          </Link>
          <WaitingPaymentActions groupId={groupId} paymentId={p.paymentId} />
        </div>
      ))}
      {disputes.map((d) => (
        <Link
          key={`${d.expenseId}-${d.disputerName}`}
          href={`/groups/${groupId}/expenses/${d.expenseId}`}
          className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5"
        >
          <span className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-background text-muted-foreground">
              <Flag className="size-4" strokeWidth={1.75} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold">{d.disputerName} disputed their share</span>
              <span className="block text-[13px] leading-[18px] text-muted-foreground">
                {d.description}: “{d.reason}”
              </span>
            </span>
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      ))}
    </Panel>
  );
}
