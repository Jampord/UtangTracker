import { and, asc, eq, isNull } from 'drizzle-orm';
import { groupInvites, groupMembers, groups } from '@/db/schema';
import { isUniqueViolationOn } from '@/db/errors';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';
import { parseOrInvalid } from '@/lib/parse';
import { displayNameSchema } from '@/lib/validation';
import { findActiveMemberByName } from '@/features/members/membership';

export type InviteResolution =
  | { status: 'invalid' }
  | { status: 'member'; groupId: string }
  | {
      status: 'open';
      groupId: string;
      groupName: string;
      placeholders: Array<{ id: string; displayName: string }>;
    };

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

async function isActiveMember(db: Db, groupId: string, userId: string): Promise<boolean> {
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
  let updated: Array<{ id: string }>;
  try {
    updated = await db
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
      .returning({ id: groupMembers.id });
  } catch (err) {
    if (isUniqueViolationOn(err, 'group_members_user_uq')) {
      throw new DomainError('CONFLICT', ALREADY_IN);
    }
    throw err;
  }
  if (updated.length === 0) {
    throw new DomainError('CONFLICT', 'Someone already claimed this name.');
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
    await db.insert(groupMembers).values({
      groupId: invite.groupId,
      userId: input.userId,
      displayName,
      claimedAt: new Date(),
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
