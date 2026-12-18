import { and, eq, isNull, sql } from 'drizzle-orm';
import { groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';
import { UUID } from '@/lib/uuid';

export async function requireMembership(
  db: Db,
  groupId: string,
  userId: string,
): Promise<{ memberId: string; role: 'admin' | 'member' }> {
  if (!UUID.test(groupId)) throw new DomainError('NOT_FOUND', 'Group not found.');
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

export async function requireAdmin(
  db: Db,
  groupId: string,
  userId: string,
): Promise<{ memberId: string; role: 'admin' }> {
  const viewer = await requireMembership(db, groupId, userId);
  if (viewer.role !== 'admin') throw new DomainError('FORBIDDEN', 'Only admins can do that.');
  return { memberId: viewer.memberId, role: 'admin' };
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
