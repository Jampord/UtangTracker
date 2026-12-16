import { and, eq, isNull } from 'drizzle-orm';
import { groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';

export async function requireMembership(
  db: Db,
  groupId: string,
  userId: string,
): Promise<{ memberId: string; role: 'admin' | 'member' }> {
  const [row] = await db
    .select({ memberId: groupMembers.id, role: groupMembers.role })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        eq(groupMembers.userId, userId),
        isNull(groupMembers.leftAt),
      ),
    )
    .limit(1);
  if (!row) throw new DomainError('NOT_FOUND', 'Group not found.');
  return row;
}
