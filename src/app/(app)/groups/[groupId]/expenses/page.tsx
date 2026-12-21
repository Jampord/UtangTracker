import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Plus } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { BackLink } from '@/components/back-link';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button-variants';
import { db } from '@/db/client';
import { listExpenses, type ExpenseListItem } from '@/features/expenses/service';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { ExpenseRows, NoExpenses } from '../expense-list';

export const metadata: Metadata = { title: 'All expenses' };

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function byMonth(items: ExpenseListItem[]) {
  const months: Array<{ label: string; items: ExpenseListItem[] }> = [];
  for (const item of items) {
    const label = MONTH.format(new Date(`${item.occurredOn}T00:00:00Z`));
    const last = months.at(-1);
    if (last?.label === label) last.items.push(item);
    else months.push({ label, items: [item] });
  }
  return months;
}

async function AllExpensesContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/expenses` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const expenses = await listExpenses(db, { actorUserId: user.id, groupId: group.id, limit: 500 });
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <BackLink href={`/groups/${group.id}`} label={group.name} />
        <h1 className="text-[22px] leading-7 font-[650]">All expenses</h1>
      </div>
      {expenses.length === 0 ? (
        <Panel>
          <NoExpenses />
        </Panel>
      ) : (
        <div className="overflow-hidden rounded-panel bg-card">
          {byMonth(expenses).map((month, i) => (
            <section key={month.label} className={i > 0 ? 'border-t border-border' : undefined}>
              <h2 className="px-4 pt-4 pb-1 text-[13px] font-semibold text-muted-foreground">
                {month.label}
              </h2>
              <div className="divide-y divide-border">
                <ExpenseRows groupId={group.id} items={month.items} />
              </div>
            </section>
          ))}
        </div>
      )}
      <ActionBar>
        <Link href={`/groups/${group.id}/expenses/new`} className={buttonVariants({ className: 'w-full' })}>
          <Plus aria-hidden />
          Add expense
        </Link>
      </ActionBar>
    </div>
  );
}

export default function AllExpensesPage({ params }: PageProps<'/groups/[groupId]/expenses'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AllExpensesContent params={params} />
    </Suspense>
  );
}
