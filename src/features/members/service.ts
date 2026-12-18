import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { expenses, expenseSplits, groupMembers, payments } from '@/db/schema';
import { isUniqueViolationOn } from '@/db/errors';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';
import { parseOrInvalid } from '@/lib/parse';
import { displayNameSchema } from '@/lib/validation';
import { recordEvent } from '@/features/activity/record';
import { isMemberSettled } from '@/features/balances/service';
import { findActiveMemberByName, requireAdmin, requireMembership } from './membership';

function nameTakenError(existingName: string): DomainError {
  return new DomainError('CONFLICT', `Someone in this group is already called "${existingName}".`);
}

export async function addPlaceholder(
  db: Db,
  input: { actorUserId: string; groupId: string; displayName: string },
): Promise<{ memberId: string }> {
  const actor = await requireMembership(db, input.groupId, input.actorUserId);
  const displayName = parseOrInvalid(displayNameSchema, input.displayName);
  const clash = await findActiveMemberByName(db, input.groupId, displayName);
  if (clash) throw nameTakenError(clash.displayName);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(groupMembers)
        .values({ groupId: input.groupId, displayName })
        .returning({ id: groupMembers.id });
      await recordEvent(tx, {
        groupId: input.groupId,
        actorMemberId: actor.memberId,
        entityType: 'member',
        entityId: row.id,
        type: 'member_added',
        payload: { name: displayName },
      });
      return { memberId: row.id };
    });
  } catch (err) {
    if (isUniqueViolationOn(err, 'group_members_name_uq')) {
      const winner = await findActiveMemberByName(db, input.groupId, displayName);
      throw nameTakenError(winner?.displayName ?? displayName);
    }
    throw err;
  }
}

export async function unlinkMember(
  db: Db,
  input: { actorUserId: string; groupId: string; memberId: string },
): Promise<void> {
  const admin = await requireAdmin(db, input.groupId, input.actorUserId);
  await db.transaction(async (tx) => {
    const [unlinked] = await tx
      .update(groupMembers)
      .set({ userId: null, claimedAt: null })
      .where(
        and(
          eq(groupMembers.id, input.memberId),
          eq(groupMembers.groupId, input.groupId),
          eq(groupMembers.role, 'member'),
          isNull(groupMembers.leftAt),
          isNotNull(groupMembers.userId),
        ),
      )
      .returning({ id: groupMembers.id, displayName: groupMembers.displayName });
    if (!unlinked) {
      throw new DomainError('INVALID', "Only joined members who aren't admins can be unlinked.");
    }
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: admin.memberId,
      entityType: 'member',
      entityId: unlinked.id,
      type: 'member_unlinked',
      payload: { name: unlinked.displayName },
    });
  });
}

export type LeaveBlocker = 'balance' | 'pending_payment' | 'open_dispute';

/** Why a member can't leave or be removed right now: balance first, then a pending payment, then an open dispute. */
export async function leaveBlocker(db: Db, groupId: string, memberId: string): Promise<LeaveBlocker | null> {
  if (!(await isMemberSettled(db, groupId, memberId))) return 'balance';
  const [pending] = await db
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.groupId, groupId),
        eq(payments.status, 'pending'),
        or(eq(payments.fromMemberId, memberId), eq(payments.toMemberId, memberId)),
      ),
    )
    .limit(1);
  if (pending) return 'pending_payment';
  const [dispute] = await db
    .select({ id: expenseSplits.id })
    .from(expenseSplits)
    .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
    .where(
      and(
        eq(expenses.groupId, groupId),
        isNull(expenses.deletedAt),
        isNotNull(expenseSplits.disputedAt),
        or(
          eq(expenseSplits.memberId, memberId),
          eq(expenses.payerMemberId, memberId),
          eq(expenses.createdByMemberId, memberId),
        ),
      ),
    )
    .limit(1);
  return dispute ? 'open_dispute' : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function leaveGroup(db: Db, input: { actorUserId: string; groupId: string }): Promise<void> {
  const me = await requireMembership(db, input.groupId, input.actorUserId);
  await db.transaction(async (tx) => {
    const blocker = await leaveBlocker(tx, input.groupId, me.memberId);
    if (blocker === 'balance') {
      throw new DomainError('INVALID', 'Settle up first. You can leave once your balance in this group is ₱0.');
    }
    if (blocker === 'pending_payment') {
      throw new DomainError('INVALID', 'You have a payment waiting to be confirmed or cancelled.');
    }
    if (blocker === 'open_dispute') {
      throw new DomainError(
        'INVALID',
        "There's an open dispute on an expense you're part of. It needs to be withdrawn or fixed first.",
      );
    }
    const [left] = await tx
      .update(groupMembers)
      .set({ leftAt: new Date() })
      .where(and(eq(groupMembers.id, me.memberId), isNull(groupMembers.leftAt)))
      .returning({ displayName: groupMembers.displayName });
    if (!left) throw new DomainError('NOT_FOUND', 'Group not found.');

    let newAdminName: string | undefined;
    if (me.role === 'admin') {
      const [otherAdmin] = await tx
        .select({ id: groupMembers.id })
        .from(groupMembers)
        .where(
          and(eq(groupMembers.groupId, input.groupId), eq(groupMembers.role, 'admin'), isNull(groupMembers.leftAt)),
        )
        .limit(1);
      if (!otherAdmin) {
        const [next] = await tx
          .select({ id: groupMembers.id, displayName: groupMembers.displayName })
          .from(groupMembers)
          .where(
            and(
              eq(groupMembers.groupId, input.groupId),
              isNull(groupMembers.leftAt),
              isNotNull(groupMembers.userId),
            ),
          )
          .orderBy(asc(groupMembers.joinedAt), asc(groupMembers.id))
          .limit(1);
        if (next) {
          await tx.update(groupMembers).set({ role: 'admin' }).where(eq(groupMembers.id, next.id));
          newAdminName = next.displayName;
        }
      }
    }
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: me.memberId,
      entityType: 'member',
      entityId: me.memberId,
      type: 'member_left',
      payload: newAdminName ? { name: left.displayName, newAdminName } : { name: left.displayName },
    });
  });
}

export async function removeMember(
  db: Db,
  input: { actorUserId: string; groupId: string; memberId: string },
): Promise<void> {
  const admin = await requireAdmin(db, input.groupId, input.actorUserId);
  if (input.memberId === admin.memberId) throw new DomainError('INVALID', 'Use Leave group to leave.');
  const gone = () => new DomainError('NOT_FOUND', "That person isn't in this group anymore.");
  if (!UUID.test(input.memberId)) throw gone();
  await db.transaction(async (tx) => {
    const [target] = await tx
      .select({ id: groupMembers.id, displayName: groupMembers.displayName, role: groupMembers.role })
      .from(groupMembers)
      .where(
        and(
          eq(groupMembers.id, input.memberId),
          eq(groupMembers.groupId, input.groupId),
          isNull(groupMembers.leftAt),
        ),
      );
    if (!target) throw gone();
    if (target.role === 'admin') throw new DomainError('INVALID', "Admins can't be removed.");
    const blocker = await leaveBlocker(tx, input.groupId, target.id);
    if (blocker === 'balance') {
      throw new DomainError(
        'INVALID',
        `${target.displayName} still has a balance in this group. They can be removed once it's ₱0.`,
      );
    }
    if (blocker === 'pending_payment') {
      throw new DomainError(
        'INVALID',
        `${target.displayName} has a payment waiting to be confirmed or cancelled.`,
      );
    }
    if (blocker === 'open_dispute') {
      throw new DomainError(
        'INVALID',
        `${target.displayName} has an open dispute on an expense. It needs to be withdrawn or fixed first.`,
      );
    }
    await tx.update(groupMembers).set({ leftAt: new Date() }).where(eq(groupMembers.id, target.id));
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: admin.memberId,
      entityType: 'member',
      entityId: target.id,
      type: 'member_removed',
      payload: { name: target.displayName },
    });
  });
}
