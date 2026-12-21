import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CalendarDays, Flag, Pencil } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { Amount } from '@/components/amount';
import { Avatar } from '@/components/avatar';
import { BackLink } from '@/components/back-link';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel, Row } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button-variants';
import { loadExpenseOrNotFound } from '@/features/expenses/load';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { formatDate } from '@/lib/dates';
import { DeleteExpenseButton } from './delete-expense-button';
import { WithdrawDisputeButton } from './dispute-controls';

export const metadata: Metadata = { title: 'Expense' };

const SPLIT_LABEL = {
  equal: (n: number) => `Split equally among ${n}`,
  exact: () => 'Split by exact amounts',
  iou: () => 'One person owes',
} as const;

async function ExpenseContent({ params }: { params: Promise<{ groupId: string; expenseId: string }> }) {
  const { groupId, expenseId } = await params;
  const user = await requireUser({
    next: `/groups/${groupId}/expenses/${expenseId}`,
  });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const expense = await loadExpenseOrNotFound(user.id, groupId, expenseId);
  const viewer = group.viewer.memberId;
  const you = (id: string, name: string) => (id === viewer ? `${name} (you)` : name);
  const addedBy = expense.createdBy.memberId === viewer ? 'you' : expense.createdBy.name;
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <BackLink href={`/groups/${group.id}`} label={group.name} />
        <h1 className="text-[22px] leading-7 font-[650] break-words">{expense.description}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
          <CalendarDays aria-hidden className="size-4" strokeWidth={1.75} />
          {formatDate(expense.occurredOn)}
        </p>
      </div>
      <Panel>
        <div className="px-4 pt-5 pb-4">
          <p className="flex items-center gap-2 text-[15px] font-semibold">
            <Avatar id={expense.payer.id} name={expense.payer.name} size={28} />
            Paid by {you(expense.payer.id, expense.payer.name)}
          </p>
          <Amount
            centavos={expense.totalCentavos}
            currency={expense.currency}
            size="hero"
            className="mt-2 block"
          />
          <p className="mt-1.5 text-muted-foreground">{SPLIT_LABEL[expense.mode](expense.splits.length)}</p>
        </div>
        {expense.splits.map((s) => (
          <Row
            key={s.memberId}
            lead={<Avatar id={s.memberId} name={s.name} size={28} />}
            title={
              <>
                {you(s.memberId, s.name)}
                {s.memberId === expense.payer.id && (
                  <span className="font-normal text-muted-foreground"> (paid)</span>
                )}
              </>
            }
            subtitle={
              s.disputed && (
                <>
                  <span className="mt-1 flex items-center gap-1.5 font-semibold text-foreground">
                    <Flag aria-hidden className="size-3.5" strokeWidth={1.75} />
                    Disputed by {s.memberId === viewer ? 'you' : s.name}
                  </span>
                  {s.disputeReason && <span className="block whitespace-normal">“{s.disputeReason}”</span>}
                </>
              )
            }
            trailing={<Amount centavos={s.amountCentavos} currency={expense.currency} size="row" />}
            className="min-h-[52px]"
          />
        ))}
        {expense.viewerCanDispute && (
          <Row
            href={`/groups/${group.id}/expenses/${expense.id}/dispute`}
            lead={
              <span aria-hidden className="grid size-8 place-items-center rounded-full bg-background text-muted-foreground">
                <Flag className="size-4" strokeWidth={1.75} />
              </span>
            }
            title="Dispute my share"
            className="min-h-14"
          />
        )}
      </Panel>
      <p className="px-1 text-muted-foreground">
        Added by {addedBy}.{expense.dueOn && ` Due ${formatDate(expense.dueOn)}.`}
      </p>
      {expense.canDelete && <DeleteExpenseButton groupId={group.id} expenseId={expense.id} />}
      {(expense.canEdit || expense.viewerHasDispute) && (
        <ActionBar>
          {expense.canEdit && (
            <Link
              href={`/groups/${group.id}/expenses/${expense.id}/edit`}
              className={buttonVariants({ className: 'w-full' })}
            >
              <Pencil aria-hidden />
              Edit expense
            </Link>
          )}
          {expense.viewerHasDispute && <WithdrawDisputeButton groupId={group.id} expenseId={expense.id} />}
        </ActionBar>
      )}
    </div>
  );
}

export default function ExpensePage({ params }: PageProps<'/groups/[groupId]/expenses/[expenseId]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExpenseContent params={params} />
    </Suspense>
  );
}
