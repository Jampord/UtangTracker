import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Wallet } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { BackLink } from '@/components/back-link';
import { EmptyState } from '@/components/empty-state';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db/client';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { listPayments } from '@/features/payments/service';
import { requireUser } from '@/lib/auth/session';
import { PaymentRows } from '../payment-rows';

export const metadata: Metadata = { title: 'Payments' };

async function PaymentsContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/payments` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const items = await listPayments(db, { actorUserId: user.id, groupId: group.id, limit: 500 });
  const viewerName = group.members.find((m) => m.isYou)?.displayName ?? '';
  const now = new Date();
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div>
        <BackLink href={`/groups/${group.id}`} label={group.name} />
        <h1 className="text-[22px] leading-7 font-[650]">Payments</h1>
      </div>
      <Panel>
        {items.length === 0 ? (
          <EmptyState icon={Wallet} text="No payments yet." />
        ) : (
          <PaymentRows groupId={group.id} items={items} viewerName={viewerName} now={now} />
        )}
      </Panel>
      <ActionBar>
        <Link href={`/groups/${group.id}/payments/new`} className={buttonVariants({ className: 'w-full' })}>
          Record payment
        </Link>
      </ActionBar>
    </div>
  );
}

export default function PaymentsPage({ params }: PageProps<'/groups/[groupId]/payments'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PaymentsContent params={params} />
    </Suspense>
  );
}
