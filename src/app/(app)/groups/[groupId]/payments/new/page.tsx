import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { db } from '@/db/client';
import { getPayables } from '@/features/balances/service';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { getReceiptStore } from '@/lib/receipts/store';
import { PaymentForm } from '../payment-form';

export const metadata: Metadata = { title: 'Record payment' };

async function NewPaymentContent({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ with?: string | string[] }>;
}) {
  const { groupId } = await params;
  const { with: withParam } = await searchParams;
  const user = await requireUser({ next: `/groups/${groupId}/payments/new` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const payables = await getPayables(db, { actorUserId: user.id, groupId: group.id });
  const placeholders = group.members.filter((m) => m.isPlaceholder).map((m) => m.id);
  return (
    <PaymentForm
      groupId={group.id}
      groupName={group.name}
      viewerMemberId={group.viewer.memberId}
      payables={payables.map((p) => ({ ...p, isPlaceholder: placeholders.includes(p.memberId) }))}
      initialMemberId={typeof withParam === 'string' ? withParam : null}
      receiptsEnabled={getReceiptStore() !== null}
    />
  );
}

export default function NewPaymentPage({ params, searchParams }: PageProps<'/groups/[groupId]/payments/new'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewPaymentContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
