import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CircleCheck, CircleX, Clock, Undo2, type LucideIcon } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { Amount } from '@/components/amount';
import { Avatar } from '@/components/avatar';
import { BackLink } from '@/components/back-link';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel, Row } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button-variants';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { loadPaymentOrNotFound } from '@/features/payments/load';
import type { PaymentDetail } from '@/features/payments/service';
import { undoPrompt } from '@/features/payments/undo-copy';
import { requireUser } from '@/lib/auth/session';
import { formatDate, todayInManila } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import { PaymentActions } from './payment-actions';

export const metadata: Metadata = { title: 'Payment' };

type Status = { label: string; icon: LucideIcon; tone: string; counts: boolean };

function statusOf(p: PaymentDetail, viewerIsRecipient: boolean): Status {
  if (p.isReversal) return { label: 'Undo record', icon: Undo2, tone: 'bg-background text-muted-foreground', counts: false };
  if (p.status === 'pending') {
    return {
      label: viewerIsRecipient ? 'Waiting for you' : `Waiting for ${p.to.name} to confirm`,
      icon: Clock,
      tone: 'bg-background text-foreground',
      counts: true,
    };
  }
  if (p.status === 'confirmed') {
    return p.undone
      ? { label: 'Undone', icon: Undo2, tone: 'bg-background text-muted-foreground', counts: false }
      : { label: 'Confirmed', icon: CircleCheck, tone: 'bg-owed/10 text-owed', counts: true };
  }
  if (p.status === 'rejected') {
    return { label: 'Not received', icon: CircleX, tone: 'bg-owe/10 text-owe', counts: false };
  }
  return { label: 'Cancelled', icon: CircleX, tone: 'bg-background text-muted-foreground', counts: false };
}

function describe(p: PaymentDetail, viewerId: string, on: string): string {
  const you = (id: string, name: string) => (id === viewerId ? 'You' : name);
  if (p.isReversal) return 'This reverses an earlier payment.';
  switch (p.status) {
    case 'pending':
      return p.to.id === viewerId
        ? `${p.from.name} says they paid you. Confirm once it arrives.`
        : `It doesn't count toward balances until ${p.to.name} confirms.`;
    case 'confirmed': {
      if (p.undone) {
        const who = p.undoneBy ? you(p.undoneBy.id, p.undoneBy.name) : 'Someone';
        const owes = p.from.id === viewerId ? 'You owe' : `${p.from.name} owes`;
        const target = p.to.id === viewerId ? 'you' : p.to.name;
        return `${who} undid this payment. ${owes} ${target} ${formatMoney(p.amountCentavos, p.currency)} again.`;
      }
      const verb = p.recordedByMemberId === p.to.id ? 'recorded' : 'confirmed';
      return `${you(p.to.id, p.to.name)} ${verb} this on ${on}. It counts toward balances.`;
    }
    case 'rejected':
      return `${you(p.to.id, p.to.name)} marked this as not received. It doesn't count toward balances.`;
    case 'cancelled':
      return `${p.recordedByMemberId === viewerId ? 'You' : p.recordedBy} cancelled this payment. It doesn't count toward balances.`;
  }
}

async function PaymentContent({ params }: { params: Promise<{ groupId: string; paymentId: string }> }) {
  const { groupId, paymentId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/payments/${paymentId}` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const payment = await loadPaymentOrNotFound(user.id, groupId, paymentId);
  const viewer = group.viewer.memberId;
  const status = statusOf(payment, payment.to.id === viewer);
  const Icon = status.icon;
  const recorded = formatDate(todayInManila(new Date(payment.createdAt)));
  const resolved = payment.resolvedAt ? formatDate(todayInManila(new Date(payment.resolvedAt))) : recorded;
  const person = (id: string, name: string, you: string) => (id === viewer ? you : name);
  const hasActions = Object.values(payment.can).some(Boolean);
  const canRecordAgain = payment.status === 'rejected' && payment.from.id === viewer;
  const receiptUrl = `/groups/${group.id}/payments/${payment.id}/receipt`;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <BackLink href={`/groups/${group.id}`} label={group.name} />
        <h1 className="text-[22px] leading-7 font-[650]">Payment</h1>
      </div>
      <Panel>
        <div className="px-4 pt-5 pb-5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold">
            <Avatar id={payment.from.id} name={payment.from.name} size={28} />
            {person(payment.from.id, payment.from.name, 'You')} paid
            <Avatar id={payment.to.id} name={payment.to.name} size={28} />
            {person(payment.to.id, payment.to.name, 'you')}
          </p>
          <Amount
            centavos={payment.amountCentavos}
            currency={payment.currency}
            size="hero"
            className={cn('mt-2 block', !status.counts && 'text-muted-foreground line-through decoration-2')}
          />
          <p
            className={cn(
              'mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold',
              status.tone,
            )}
          >
            <Icon aria-hidden className="size-4" strokeWidth={1.75} />
            {status.label}
          </p>
          <p className="mt-2.5 text-muted-foreground">{describe(payment, viewer, resolved)}</p>
        </div>
      </Panel>
      <Panel>
        {payment.referenceNo && (
          <Row title={<span className="font-normal text-muted-foreground">Reference no.</span>} trailing={<span className="text-[15px] tabular-nums">{payment.referenceNo}</span>} className="min-h-[52px]" />
        )}
        {payment.note && (
          <Row title={<span className="font-normal text-muted-foreground">Note</span>} trailing={<span className="text-[15px]">{payment.note}</span>} className="min-h-[52px]" />
        )}
        <Row title={<span className="font-normal text-muted-foreground">Recorded</span>} trailing={<span className="text-[15px]">{recorded}</span>} className="min-h-[52px]" />
        {payment.hasProof && (
          <Row
            title={<span className="font-normal text-muted-foreground">Screenshot</span>}
            trailing={
              <a href={receiptUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-control">
                {/* Private route, so next/image's optimizer cannot fetch it. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={receiptUrl} alt="Receipt" className="h-[76px] w-auto max-w-[120px] rounded-[8px] border border-border object-cover" />
                <span className="text-[15px] font-semibold underline decoration-border underline-offset-3">View</span>
              </a>
            }
            className="min-h-[92px]"
          />
        )}
      </Panel>
      {hasActions && (
        <PaymentActions
          groupId={group.id}
          paymentId={payment.id}
          can={payment.can}
          recipient={payment.to.name}
          undoPrompt={undoPrompt(payment, viewer)}
        />
      )}
      {!hasActions && canRecordAgain && (
        <ActionBar>
          <Link href={`/groups/${group.id}/payments/new?with=${payment.to.id}`} className={buttonVariants({ className: 'w-full' })}>
            Record payment
          </Link>
        </ActionBar>
      )}
    </div>
  );
}

export default function PaymentPage({ params }: PageProps<'/groups/[groupId]/payments/[paymentId]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PaymentContent params={params} />
    </Suspense>
  );
}
