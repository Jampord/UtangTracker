import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { todayInManila } from '@/lib/dates';
import { ExpenseForm } from '../expense-form';

export const metadata: Metadata = { title: 'Add expense' };

async function NewExpenseContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/expenses/new` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const members = group.members.map((m) => ({ id: m.id, name: m.displayName }));
  return (
    <ExpenseForm
      groupId={group.id}
      groupName={group.name}
      viewerMemberId={group.viewer.memberId}
      members={members}
      defaults={{
        description: '',
        amount: '',
        payerMemberId: group.viewer.memberId,
        mode: 'equal',
        participantIds: members.map((m) => m.id),
        exactAmounts: Object.fromEntries(members.map((m) => [m.id, ''])),
        debtorMemberId: '',
        occurredOn: todayInManila(),
        dueOn: '',
      }}
    />
  );
}

export default function NewExpensePage({ params }: PageProps<'/groups/[groupId]/expenses/new'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewExpenseContent params={params} />
    </Suspense>
  );
}
