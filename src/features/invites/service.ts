import { randomBytes } from 'node:crypto';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { groupInvites, groupMembers, groups } from '@/db/schema';
import { isUniqueViolationOn } from '@/db/errors';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';
import { parseOrInvalid } from '@/lib/parse';
import { displayNameSchema } from '@/lib/validation';
import { recordEvent } from '@/features/activity/record';
import { findActiveMemberByName, isActiveMember, requireAdmin } from '@/features/members/membership';

export type InviteResolution =
  | { status: 'invalid' }
  | { status: 'member'; groupId: string }
  | {
      status: 'open';
      groupId: string;
      groupName: string;
      placeholders: Array<{ id: string; displayName: string }>;
    };

export function newInviteToken(): string {
  return randomBytes(18).toString('base64url');
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** A group left with no active admin gets one: whoever joins or claims next. */
async function assignAdminIfNone(tx: Tx, groupId: string, memberId: string, name: string): Promise<void> {
  const [admin] = await tx
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.role, 'admin'), isNull(groupMembers.leftAt)))
    .limit(1);
  if (admin) return;
  await tx.update(groupMembers).set({ role: 'admin' }).where(eq(groupMembers.id, memberId));
  await recordEvent(tx, {
    groupId,
    actorMemberId: memberId,
    entityType: 'member',
    entityId: memberId,
    type: 'admin_assigned',
    payload: { name },
  });
}

const ALREADY_IN = "You're already in this group.";

async function findActiveInvite(db: Db, token: string) {
  const [row] = await db
    .select({ groupId: groupInvites.groupId, groupName: groups.name })
    .from(groupInvites)
    .innerJoin(groups, eq(groups.id, groupInvites.groupId))
    .where(and(eq(groupInvites.token, token), isNull(groupInvites.revokedAt)));
  return row;
}

async function requireInvite(db: Db, token: string) {
  const invite = await findActiveInvite(db, token);
  if (!invite) {
    throw new DomainError(
      'NOT_FOUND',
      'This invite link is no longer valid. Ask someone in the group for a new one.',
    );
  }
  return invite;
}

/** Public: what an invite link preview may show. No member names. */
export async function getInvitePreview(
  db: Db,
  token: string,
): Promise<{ groupName: string; memberCount: number } | null> {
  const invite = await findActiveInvite(db, token);
  if (!invite) return null;
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, invite.groupId), isNull(groupMembers.leftAt)));
  return { groupName: invite.groupName, memberCount: count };
}

export async function resolveInvite(
  db: Db,
  input: { token: string; userId: string },
): Promise<InviteResolution> {
  const invite = await findActiveInvite(db, input.token);
  if (!invite) return { status: 'invalid' };
  if (await isActiveMember(db, invite.groupId, input.userId)) {
    return { status: 'member', groupId: invite.groupId };
  }
  const placeholders = await db
    .select({ id: groupMembers.id, displayName: groupMembers.displayName })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, invite.groupId),
        isNull(groupMembers.userId),
        isNull(groupMembers.leftAt),
      ),
    )
    .orderBy(asc(groupMembers.displayName));
  return { status: 'open', groupId: invite.groupId, groupName: invite.groupName, placeholders };
}

export async function claimPlaceholder(
  db: Db,
  input: { token: string; userId: string; memberId: string },
): Promise<{ groupId: string }> {
  const invite = await requireInvite(db, input.token);
  if (await isActiveMember(db, invite.groupId, input.userId)) {
    throw new DomainError('CONFLICT', ALREADY_IN);
  }
  try {
    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(groupMembers)
        .set({ userId: input.userId, claimedAt: new Date() })
        .where(
          and(
            eq(groupMembers.id, input.memberId),
            eq(groupMembers.groupId, invite.groupId),
            isNull(groupMembers.userId),
            isNull(groupMembers.leftAt),
          ),
        )
        .returning({ id: groupMembers.id, displayName: groupMembers.displayName });
      if (!claimed) throw new DomainError('CONFLICT', 'Someone already claimed this name.');
      await recordEvent(tx, {
        groupId: invite.groupId,
        actorMemberId: claimed.id,
        entityType: 'member',
        entityId: claimed.id,
        type: 'member_claimed',
        payload: { name: claimed.displayName },
      });
      await assignAdminIfNone(tx, invite.groupId, claimed.id, claimed.displayName);
    });
  } catch (err) {
    if (isUniqueViolationOn(err, 'group_members_user_uq')) {
      throw new DomainError('CONFLICT', ALREADY_IN);
    }
    throw err;
  }
  return { groupId: invite.groupId };
}

function nameTakenOnJoin(existingName: string): DomainError {
  return new DomainError(
    'CONFLICT',
    `Someone in this group is already called "${existingName}". If that's you, pick your name from the list.`,
  );
}

export async function joinAsNewMember(
  db: Db,
  input: { token: string; userId: string; displayName: string },
): Promise<{ groupId: string }> {
  const invite = await requireInvite(db, input.token);
  const displayName = parseOrInvalid(displayNameSchema, input.displayName);
  if (await isActiveMember(db, invite.groupId, input.userId)) {
    throw new DomainError('CONFLICT', ALREADY_IN);
  }
  const clash = await findActiveMemberByName(db, invite.groupId, displayName);
  if (clash) throw nameTakenOnJoin(clash.displayName);
  try {
    await db.transaction(async (tx) => {
      const [joined] = await tx
        .insert(groupMembers)
        .values({ groupId: invite.groupId, userId: input.userId, displayName, claimedAt: new Date() })
        .returning({ id: groupMembers.id });
      await recordEvent(tx, {
        groupId: invite.groupId,
        actorMemberId: joined.id,
        entityType: 'member',
        entityId: joined.id,
        type: 'member_joined',
        payload: { name: displayName },
      });
      await assignAdminIfNone(tx, invite.groupId, joined.id, displayName);
    });
  } catch (err) {
    if (isUniqueViolationOn(err, 'group_members_user_uq')) {
      throw new DomainError('CONFLICT', ALREADY_IN);
    }
    if (isUniqueViolationOn(err, 'group_members_name_uq')) {
      const winner = await findActiveMemberByName(db, invite.groupId, displayName);
      throw nameTakenOnJoin(winner?.displayName ?? displayName);
    }
    throw err;
  }
  return { groupId: invite.groupId };
}

export async function regenerateInvite(
  db: Db,
  input: { actorUserId: string; groupId: string },
): Promise<{ token: string }> {
  const admin = await requireAdmin(db, input.groupId, input.actorUserId);
  const token = newInviteToken();
  await db.transaction(async (tx) => {
    await tx
      .update(groupInvites)
      .set({ revokedAt: new Date() })
      .where(and(eq(groupInvites.groupId, input.groupId), isNull(groupInvites.revokedAt)));
    const [invite] = await tx
      .insert(groupInvites)
      .values({ groupId: input.groupId, token, createdByMemberId: admin.memberId })
      .returning({ id: groupInvites.id });
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: admin.memberId,
      entityType: 'invite',
      entityId: invite.id,
      type: 'invite_regenerated',
      payload: {},
    });
  });
  return { token };
}
