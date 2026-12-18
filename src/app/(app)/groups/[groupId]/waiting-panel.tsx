import Link from 'next/link';
import { Amount } from '@/components/amount';
import { Avatar } from '@/components/avatar';
import { Panel } from '@/components/panel';
import type { WaitingItem } from '@/features/waiting/service';
import { WaitingPaymentActions } from './waiting-actions';

type PaymentItem = Extract<WaitingItem, { kind: 'confirm_payment' }>;

/** Things waiting on the viewer. For now only payments to confirm; disputes join them later. */
export function WaitingPanel({
  groupId,
  items,
  memberIdByName,
}: {
  groupId: string;
  items: WaitingItem[];
  memberIdByName: Map<string, string>;
}) {
  const payments = items.filter((i): i is PaymentItem => i.kind === 'confirm_payment');
  if (payments.length === 0) return null;
  return (
    <Panel
      title="Waiting for you"
      action={
        <span className="grid h-6 min-w-6 place-items-center rounded-full bg-card px-2 text-[13px] font-semibold tabular-nums">
          {payments.length}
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
              <Avatar id={memberIdByName.get(p.fromName) ?? p.fromName} name={p.fromName} />
              <span className="truncate text-[15px] font-semibold">{p.fromName} paid you</span>
            </span>
            <Amount centavos={p.amountCentavos} currency={p.currency} size="row" />
          </Link>
          <WaitingPaymentActions groupId={groupId} paymentId={p.paymentId} />
        </div>
      ))}
    </Panel>
  );
}
