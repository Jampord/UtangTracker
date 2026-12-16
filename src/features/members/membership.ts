import { and, eq, isNull, sql } from 'drizzle-orm';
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

export async function findActiveMemberByName(
  db: Db,
  groupId: string,
  displayName: string,
): Promise<{ id: string; displayName: string } | undefined> {
  const [row] = await db
    .select({ id: groupMembers.id, displayName: groupMembers.displayName })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        isNull(groupMembers.leftAt),
        sql`lower(${groupMembers.displayName}) = lower(${displayName})`,
      ),
    )
    .limit(1);
  return row;
}

export async function isActiveMember(db: Db, groupId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        eq(groupMembers.userId, userId),
        isNull(groupMembers.leftAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}
