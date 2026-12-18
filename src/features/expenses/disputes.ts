import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { expenseSplits, groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { recordEvent } from '@/features/activity/record';
import { requireMembership } from '@/features/members/membership';
import { DomainError } from '@/lib/errors';
import { findFixer, findLiveExpense, lockLiveExpense } from './lookup';

const MAX_REASON = 140;

/**
 * The one place that decides whether a member may dispute their share.
 * Returns the reason they can't, or null when they can.
 */
export function disputeBlock(input: {
  viewerMemberId: string;
  createdByMemberId: string;
  payerMemberId: string;
  payerName: string;
  payerLeft: boolean;
  /** False when nobody can edit the expense right now, so a dispute could never be resolved. */
  hasFixer: boolean;
  share: { disputedAt: Date | null } | null;
}): DomainError | null {
  const { viewerMemberId, share } = input;
  if (viewerMemberId === input.createdByMemberId) {
    return new DomainError('INVALID', 'You added this expense, so edit it instead.');
  }
  if (viewerMemberId === input.payerMemberId) {
    return new DomainError('INVALID', "You paid for this expense, so you can't dispute a share of it.");
  }
  if (!share) return new DomainError('INVALID', "You don't have a share in this expense.");
  if (share.disputedAt) return new DomainError('CONFLICT', 'You already disputed this share.');
  if (input.payerLeft) {
    return new DomainError('INVALID', `${input.payerName} has left the group, so this share can't be disputed.`);
  }
  if (!input.hasFixer) {
    return new DomainError('INVALID', "Nobody can fix this expense right now, so this share can't be disputed.");
  }
  return null;
}

function cleanReason(raw: string): string {
  const reason = raw.trim().replace(/\s+/g, ' ');
  if (!reason) throw new DomainError('INVALID', "Say what's wrong with your share.");
  if ([...reason].length > MAX_REASON) throw new DomainError('INVALID', 'Use 140 characters or fewer.');
  return reason;
}

export async function disputeShare(
  db: Db,
  input: { actorUserId: string; groupId: string; expenseId: string; reason: string },
): Promise<void> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const reason = cleanReason(input.reason);
  await findLiveExpense(db, input.groupId, input.expenseId);
  const [me] = await db
    .select({ name: groupMembers.displayName })
    .from(groupMembers)
    .where(eq(groupMembers.id, viewer.memberId));
  await db.transaction(async (tx) => {
    // Hold the expense row so an edit can't rewrite the shares between our checks and our update.
    const row = await lockLiveExpense(tx, input.groupId, input.expenseId);
    const [payer] = await tx
      .select({ name: groupMembers.displayName, leftAt: groupMembers.leftAt })
      .from(groupMembers)
      .where(eq(groupMembers.id, row.payerMemberId));
    const [share] = await tx
      .select({ amountCentavos: expenseSplits.amountCentavos, disputedAt: expenseSplits.disputedAt })
      .from(expenseSplits)
      .where(and(eq(expenseSplits.expenseId, row.id), eq(expenseSplits.memberId, viewer.memberId)));
    const block = disputeBlock({
      viewerMemberId: viewer.memberId,
      createdByMemberId: row.createdByMemberId,
      payerMemberId: row.payerMemberId,
      payerName: payer.name,
      payerLeft: payer.leftAt !== null,
      hasFixer: (await findFixer(tx, row)) !== null,
      share: share ?? null,
    });
    if (block) throw block;
    const marked = await tx
      .update(expenseSplits)
      .set({ disputedAt: new Date(), disputeReason: reason })
      .where(
        and(
          eq(expenseSplits.expenseId, row.id),
          eq(expenseSplits.memberId, viewer.memberId),
          isNull(expenseSplits.disputedAt),
        ),
      )
      .returning({ id: expenseSplits.memberId });
    if (marked.length === 0) throw new DomainError('CONFLICT', 'You already disputed this share.');
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: viewer.memberId,
      entityType: 'expense',
      entityId: row.id,
      type: 'share_disputed',
      payload: {
        description: row.description,
        name: me.name,
        amountCentavos: share.amountCentavos,
        currency: row.currency,
        reason,
      },
    });
  });
}

export async function withdrawDispute(
  db: Db,
  input: { actorUserId: string; groupId: string; expenseId: string },
): Promise<void> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  await findLiveExpense(db, input.groupId, input.expenseId);
  const [me] = await db
    .select({ name: groupMembers.displayName })
    .from(groupMembers)
    .where(eq(groupMembers.id, viewer.memberId));
  await db.transaction(async (tx) => {
    const row = await lockLiveExpense(tx, input.groupId, input.expenseId);
    const cleared = await tx
      .update(expenseSplits)
      .set({ disputedAt: null, disputeReason: null })
      .where(
        and(
          eq(expenseSplits.expenseId, row.id),
          eq(expenseSplits.memberId, viewer.memberId),
          isNotNull(expenseSplits.disputedAt),
        ),
      )
      .returning({ id: expenseSplits.memberId });
    if (cleared.length === 0) throw new DomainError('INVALID', "There's no dispute to withdraw.");
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: viewer.memberId,
      entityType: 'expense',
      entityId: row.id,
      type: 'dispute_withdrawn',
      payload: { description: row.description, name: me.name },
    });
  });
}
