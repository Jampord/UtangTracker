import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { BackLink } from '@/components/back-link';
import { PageSkeleton } from '@/components/page-skeleton';
import { loadExpenseOrNotFound } from '@/features/expenses/load';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { formatMoney } from '@/lib/money';
import { DisputeForm } from '../dispute-controls';

export const metadata: Metadata = { title: 'Dispute my share' };

async function DisputeContent({ params }: { params: Promise<{ groupId: string; expenseId: string }> }) {
  const { groupId, expenseId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/expenses/${expenseId}/dispute` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const expense = await loadExpenseOrNotFound(user.id, groupId, expenseId);
  if (!expense.viewerCanDispute) notFound();
  const mine = expense.splits.find((s) => s.memberId === group.viewer.memberId);
  const fixer = expense.fixerName ?? expense.createdBy.name;
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <BackLink href={`/groups/${group.id}/expenses/${expense.id}`} label={expense.description} />
        <h1 className="text-[22px] leading-7 font-[650]">Dispute my share</h1>
      </div>
      <p className="text-[15px] leading-[22px] text-muted-foreground">
        Your share is <b className="font-semibold text-foreground tabular-nums">{formatMoney(mine?.amountCentavos ?? 0, expense.currency)}</b>.
        Tell {fixer} what looks wrong. Your share stops counting in balances until you withdraw the dispute or {fixer} fixes the expense.
      </p>
      <DisputeForm groupId={group.id} expenseId={expense.id} />
    </div>
  );
}

export default function DisputePage({
  params,
}: PageProps<'/groups/[groupId]/expenses/[expenseId]/dispute'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DisputeContent params={params} />
    </Suspense>
  );
}
