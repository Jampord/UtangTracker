import { desc, eq } from 'drizzle-orm';
import { activityEvents, groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { requireMembership } from '@/features/members/membership';
import type { ActivityEvent } from './events';

export type FeedItem = {
  id: string;
  actorName: string;
  createdAt: Date;
  entityType: string;
  entityId: string | null;
} & ActivityEvent;

export async function listActivity(
  db: Db,
  input: { actorUserId: string; groupId: string; limit?: number },
): Promise<FeedItem[]> {
  await requireMembership(db, input.groupId, input.actorUserId);
  const rows = await db
    .select({
      id: activityEvents.id,
      type: activityEvents.type,
      payload: activityEvents.payload,
      entityType: activityEvents.entityType,
      entityId: activityEvents.entityId,
      createdAt: activityEvents.createdAt,
      actorName: groupMembers.displayName,
    })
    .from(activityEvents)
    .innerJoin(groupMembers, eq(groupMembers.id, activityEvents.actorMemberId))
    .where(eq(activityEvents.groupId, input.groupId))
    .orderBy(desc(activityEvents.createdAt), desc(activityEvents.id))
    .limit(input.limit ?? 100);
  return rows as FeedItem[];
}
