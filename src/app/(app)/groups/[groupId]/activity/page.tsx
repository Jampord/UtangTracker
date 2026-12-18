import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { History } from 'lucide-react';
import { BackLink } from '@/components/back-link';
import { EmptyState } from '@/components/empty-state';
import { EventIcon, type EventKind } from '@/components/event-icon';
import { PageSkeleton } from '@/components/page-skeleton';
import { db } from '@/db/client';
import { describeEvent } from '@/features/activity/describe';
import { listActivity, type FeedItem } from '@/features/activity/service';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { formatRelative } from '@/lib/dates';

export const metadata: Metadata = { title: 'Activity' };

const KIND: Record<FeedItem['type'], EventKind> = {
  expense_created: 'added',
  expense_updated: 'edited',
  expense_deleted: 'deleted',
  member_added: 'person-added',
  member_claimed: 'joined',
  member_joined: 'joined',
  member_unlinked: 'left',
  member_left: 'left',
  member_removed: 'left',
  group_created: 'group',
  group_renamed: 'group',
  invite_regenerated: 'group',
  payment_recorded: 'payment',
  payment_confirmed: 'confirmed',
  payment_rejected: 'not-received',
  payment_cancelled: 'not-received',
  payment_undone: 'undone',
  share_disputed: 'disputed',
  dispute_withdrawn: 'withdrawn',
  dispute_cleared: 'withdrawn',
  admin_assigned: 'admin',
};

async function ActivityContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/activity` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const feed = await listActivity(db, { actorUserId: user.id, groupId: group.id });
  const now = new Date();
  return (
    <div className="flex flex-1 flex-col gap-6 pb-6">
      <div>
        <BackLink href={`/groups/${group.id}`} label={group.name} />
        <h1 className="text-[22px] leading-7 font-[650]">Activity</h1>
      </div>
      {feed.length === 0 ? (
        <div className="rounded-panel bg-card">
          <EmptyState icon={History} text="Nothing here yet." />
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-panel bg-card">
          {feed.map((item) => {
            const { text, details } = describeEvent(item);
            const href =
              item.entityType === 'payment' && item.entityId
                ? `/groups/${group.id}/payments/${item.entityId}`
                : null;
            const row = (
              <>
                <EventIcon kind={KIND[item.type]} />
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-[15px] leading-[22px] tabular-nums">{text}</p>
                  {details.map((d) => (
                    <p key={d} className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                      {d}
                    </p>
                  ))}
                </div>
                <time
                  dateTime={item.createdAt.toISOString()}
                  className="shrink-0 pt-1.5 text-[13px] text-muted-foreground"
                >
                  {formatRelative(item.createdAt, now)}
                </time>
              </>
            );
            return (
              <li key={item.id}>
                {href ? (
                  <Link
                    href={href}
                    className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-background/60"
                  >
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-start gap-3 px-4 py-3">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function ActivityPage({ params }: PageProps<'/groups/[groupId]/activity'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ActivityContent params={params} />
    </Suspense>
  );
}
