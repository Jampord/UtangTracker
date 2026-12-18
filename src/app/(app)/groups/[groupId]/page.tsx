import Link from 'next/link';
import { Suspense } from 'react';
import { Plus, Settings } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { BackLink } from '@/components/back-link';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db/client';
import { getGroupBalances, getPayables } from '@/features/balances/service';
import { listExpenses } from '@/features/expenses/service';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { listPayments } from '@/features/payments/service';
import { listWaiting } from '@/features/waiting/service';
import { requireUser } from '@/lib/auth/session';
import { getAppUrl } from '@/env';
import { AddPlaceholderForm } from './add-placeholder-form';
import { BalancesCard } from './balances-card';
import { ExpenseRows, NoExpenses } from './expense-list';
import { InviteCard } from './invite-card';
import { LeaveGroupButton } from './leave-group-button';
import { MembersPanel } from './members-panel';
import { PaymentRows } from './payment-rows';
import { WaitingPanel } from './waiting-panel';

async function GroupContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const inviteUrl = `${getAppUrl()}/join/${group.inviteToken}`;
  const count = group.members.length;
  const scope = { actorUserId: user.id, groupId: group.id };
  const [balances, expenses, payables, waiting, payments] = await Promise.all([
    getGroupBalances(db, scope),
    listExpenses(db, scope),
    getPayables(db, scope),
    listWaiting(db, scope),
    listPayments(db, { ...scope, limit: 5 }),
  ]);
  const viewerName = group.members.find((m) => m.isYou)?.displayName ?? '';
  const memberIdByName = new Map(group.members.map((m) => [m.displayName, m.id]));
  const now = new Date();
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <BackLink href="/" label="Groups" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] leading-7 font-[650] break-words">{group.name}</h1>
            <p className="mt-0.5 text-muted-foreground">{count === 1 ? '1 member' : `${count} members`}</p>
          </div>
          {group.viewer.role === 'admin' && (
            <Link
              href={`/groups/${group.id}/settings`}
              aria-label="Settings"
              className="-mt-2 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-control text-muted-foreground"
            >
              <Settings aria-hidden className="size-[22px]" strokeWidth={1.75} />
            </Link>
          )}
        </div>
      </div>
      <WaitingPanel groupId={group.id} items={waiting} memberIdByName={memberIdByName} />
      <BalancesCard groupId={group.id} balances={balances} payables={payables} />
      <Panel
        title="Expenses"
        action={
          expenses.length > 0 && (
            <Link href={`/groups/${group.id}/expenses`} className="rounded-control text-[15px] font-semibold underline decoration-border underline-offset-3 hover:decoration-current">
              See all
            </Link>
          )
        }
      >
        {expenses.length === 0 ? <NoExpenses /> : <ExpenseRows groupId={group.id} items={expenses} />}
      </Panel>
      {payments.length > 0 && (
        <Panel
          title="Payments"
          action={
            <Link
              href={`/groups/${group.id}/payments`}
              aria-label="See all payments"
              className="rounded-control text-[15px] font-semibold underline decoration-border underline-offset-3 hover:decoration-current"
            >
              See all
            </Link>
          }
        >
          <PaymentRows groupId={group.id} items={payments} viewerName={viewerName} now={now} />
        </Panel>
      )}
      <MembersPanel group={group}>
        <AddPlaceholderForm groupId={group.id} />
      </MembersPanel>
      <InviteCard url={inviteUrl} groupName={group.name} />
      <Link
        href={`/groups/${group.id}/activity`}
        className="mx-auto flex h-11 items-center rounded-control px-3 text-[15px] font-semibold underline decoration-border underline-offset-3 hover:decoration-current"
      >
        See activity
      </Link>
      <LeaveGroupButton groupId={group.id} groupName={group.name} />
      <ActionBar>
        <Link href={`/groups/${group.id}/expenses/new`} className={buttonVariants({ className: 'w-full' })}>
          <Plus aria-hidden />
          Add expense
        </Link>
      </ActionBar>
    </div>
  );
}

export default function GroupPage({ params }: PageProps<'/groups/[groupId]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GroupContent params={params} />
    </Suspense>
  );
}
