import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { loadExpenseOrNotFound } from '@/features/expenses/load';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { formatAmountInput } from '@/lib/money';
import { ExpenseForm } from '../../expense-form';

export const metadata: Metadata = { title: 'Edit expense' };

function listNames(names: string[]): string {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

async function EditExpenseContent({ params }: { params: Promise<{ groupId: string; expenseId: string }> }) {
  const { groupId, expenseId } = await params;
  const user = await requireUser({
    next: `/groups/${groupId}/expenses/${expenseId}/edit`,
  });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const expense = await loadExpenseOrNotFound(user.id, groupId, expenseId);
  if (!expense.canEdit) notFound();
  const members = group.members.map((m) => ({ id: m.id, name: m.displayName }));
  const shareOf = new Map(expense.splits.map((s) => [s.memberId, s.amountCentavos]));
  const active = new Set(members.map((m) => m.id));
  const gone = [
    ...new Set(
      [expense.payer, ...expense.splits.map((s) => ({ id: s.memberId, name: s.name }))]
        .filter((p) => !active.has(p.id))
        .map((p) => p.name),
    ),
  ];
  const notices = [
    ...expense.splits
      .filter((s) => s.disputed)
      .map(
        (s) =>
          `${s.name} disputed their share${s.disputeReason ? `: “${s.disputeReason}”` : ''}. Changing ${s.name}'s share clears the dispute.`,
      ),
    ...(gone.length > 0
      ? [`${listNames(gone)} left the group, so they can't be on this expense anymore. Check the split before saving.`]
      : []),
  ];
  const notice = notices.length > 0 ? notices.join(' ') : undefined;
  return (
    <ExpenseForm
      groupId={group.id}
      groupName={group.name}
      viewerMemberId={group.viewer.memberId}
      members={members}
      edit={{ expenseId: expense.id, updatedAt: expense.updatedAt }}
      notice={notice}
      defaults={{
        description: expense.description,
        amount: formatAmountInput(expense.totalCentavos),
        payerMemberId: active.has(expense.payer.id) ? expense.payer.id : group.viewer.memberId,
        mode: expense.mode,
        participantIds:
          expense.mode === 'equal'
            ? members.filter((m) => shareOf.has(m.id)).map((m) => m.id)
            : members.map((m) => m.id),
        exactAmounts: Object.fromEntries(
          members.map((m) => {
            const share = expense.mode === 'exact' ? shareOf.get(m.id) : undefined;
            return [m.id, share ? formatAmountInput(share) : ''];
          }),
        ),
        debtorMemberId: expense.mode === 'iou' ? expense.splits[0].memberId : '',
        occurredOn: expense.occurredOn,
        dueOn: expense.dueOn ?? '',
      }}
    />
  );
}

export default function EditExpensePage({
  params,
}: PageProps<'/groups/[groupId]/expenses/[expenseId]/edit'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditExpenseContent params={params} />
    </Suspense>
  );
}
