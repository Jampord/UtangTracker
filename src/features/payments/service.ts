import { and, desc, eq, exists, inArray, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { groupMembers, payments } from '@/db/schema';
import { isUniqueViolation, isUniqueViolationOn } from '@/db/errors';
import type { Db } from '@/db/types';
import type { PaymentSnapshot } from '@/features/activity/events';
import { recordEvent } from '@/features/activity/record';
import { payableBetween } from '@/features/balances/service';
import { requireMembership } from '@/features/members/membership';
import { DomainError } from '@/lib/errors';
import { amountSchema, formatMoney } from '@/lib/money';
import { parseOrInvalid } from '@/lib/parse';
import { paymentInputSchema } from './input';

export type PaymentStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURRENCY = 'PHP';

const notFound = () => new DomainError('NOT_FOUND', 'Payment not found.');
const goneMember = () => new DomainError('INVALID', "That person isn't in this group anymore.");
const alreadyUndone = () => new DomainError('CONFLICT', 'This payment was already undone.');

const ALREADY: Record<Exclude<PaymentStatus, 'pending'>, string> = {
  confirmed: 'This payment was already confirmed.',
  rejected: 'This payment was already marked not received.',
  cancelled: 'This payment was already cancelled.',
};

type PaymentRow = typeof payments.$inferSelect;

export type PaymentDetail = {
  id: string;
  from: { id: string; name: string };
  to: { id: string; name: string };
  amountCentavos: number;
  currency: string;
  status: PaymentStatus;
  undone: boolean;
  /** Who undid it, when it was undone. */
  undoneBy: { id: string; name: string } | null;
  isReversal: boolean;
  referenceNo: string | null;
  note: string | null;
  hasProof: boolean;
  recordedBy: string;
  recordedByMemberId: string;
  createdAt: string;
  resolvedAt: string | null;
  can: { confirm: boolean; reject: boolean; cancel: boolean; undo: boolean };
};

export type PaymentListItem = {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  fromName: string;
  toName: string;
  amountCentavos: number;
  currency: string;
  status: PaymentStatus;
  undone: boolean;
  createdAt: string;
};

async function findPayment(db: Db, groupId: string, paymentId: string): Promise<PaymentRow> {
  if (!UUID.test(paymentId)) throw notFound();
  const [row] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.groupId, groupId)));
  if (!row) throw notFound();
  return row;
}

async function memberInfo(db: Db, ids: string[]) {
  const rows = await db
    .select({
      id: groupMembers.id,
      name: groupMembers.displayName,
      userId: groupMembers.userId,
      leftAt: groupMembers.leftAt,
    })
    .from(groupMembers)
    .where(inArray(groupMembers.id, ids));
  return new Map(rows.map((r) => [r.id, r]));
}

async function snapshotOf(db: Db, row: PaymentRow): Promise<PaymentSnapshot> {
  const people = await memberInfo(db, [row.fromMemberId, row.toMemberId]);
  return {
    fromName: people.get(row.fromMemberId)!.name,
    toName: people.get(row.toMemberId)!.name,
    amountCentavos: row.amountCentavos,
    currency: row.currency,
  };
}

async function findReversal(db: Db, paymentId: string) {
  const [row] = await db
    .select({ id: payments.id, createdByMemberId: payments.createdByMemberId })
    .from(payments)
    .where(eq(payments.reversalOfPaymentId, paymentId));
  return row ?? null;
}

async function existingCreate(db: Db, id: string, groupId: string, memberId: string) {
  const [row] = await db
    .select({ groupId: payments.groupId, createdBy: payments.createdByMemberId, status: payments.status })
    .from(payments)
    .where(eq(payments.id, id));
  if (!row) return null;
  if (row.groupId === groupId && row.createdBy === memberId) return { id, status: row.status };
  throw new DomainError('CONFLICT', 'Something went wrong. Try again.');
}

type CreateInput = { actorUserId: string; groupId: string; data: unknown };

/** Both people must still be in this group. */
async function activePeople(db: Db, groupId: string, data: { fromMemberId: string; toMemberId: string }) {
  const people = await memberInfo(db, [data.fromMemberId, data.toMemberId]);
  const from = people.get(data.fromMemberId);
  const to = people.get(data.toMemberId);
  const ok = (m: typeof from) => m && m.leftAt === null;
  if (!from || !to || !ok(from) || !ok(to)) throw goneMember();
  const inGroup = await db
    .select({ id: groupMembers.id })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), inArray(groupMembers.id, [data.fromMemberId, data.toMemberId])));
  if (inGroup.length !== 2) throw goneMember();
  return { from, to };
}

/** The amount may not exceed what is owed between the two, less pending payments. */
async function assertWithinPayable(
  db: Db,
  groupId: string,
  data: { fromMemberId: string; toMemberId: string },
  amountCentavos: number,
) {
  const payable = await payableBetween(db, groupId, data.fromMemberId, data.toMemberId, CURRENCY);
  if (payable <= 0) throw new DomainError('INVALID', "There's nothing owed between you two right now.");
  if (amountCentavos > payable) {
    throw new DomainError('INVALID', `More than what's owed. The most you can record is ${formatMoney(payable)}.`);
  }
}

/**
 * Every rule createPayment applies, without inserting anything. Returns the payment when this id was already
 * created by the same person (a retry), so callers can skip storing a receipt and call createPayment again.
 */
export async function checkPaymentCreate(
  db: Db,
  input: CreateInput,
): Promise<{ existing: { id: string; status: PaymentStatus } | null }> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const data = parseOrInvalid(paymentInputSchema, input.data);
  if (!UUID.test(data.id)) throw notFound();
  const existing = await existingCreate(db, data.id, input.groupId, viewer.memberId);
  if (existing) return { existing };

  if (data.fromMemberId === data.toMemberId) {
    throw new DomainError('INVALID', 'Pick two different people.');
  }
  if (viewer.memberId !== data.fromMemberId && viewer.memberId !== data.toMemberId) {
    throw new DomainError('FORBIDDEN', 'You can only record a payment you made or received.');
  }
  const amountCentavos = amountSchema.parse(data.amount);
  await activePeople(db, input.groupId, data);
  await assertWithinPayable(db, input.groupId, data, amountCentavos);
  return { existing: null };
}

export async function createPayment(
  db: Db,
  input: CreateInput & { proofPublicId: string | null },
): Promise<{ id: string; status: PaymentStatus }> {
  const checked = await checkPaymentCreate(db, input);
  if (checked.existing) return checked.existing;
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const data = parseOrInvalid(paymentInputSchema, input.data);
  const amountCentavos = amountSchema.parse(data.amount);

  try {
    return await db.transaction(async (tx) => {
      const { from, to } = await activePeople(tx, input.groupId, data);

      // Serialize creates for this pair so a concurrent one sees our pending row when it checks the cap.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`payment:${data.fromMemberId}:${data.toMemberId}`}))`);
      // A double tap waits on the lock above; once the first commits, return it before the cap sees its row.
      const first = await existingCreate(tx, data.id, input.groupId, viewer.memberId);
      if (first) return first;
      await assertWithinPayable(tx, input.groupId, data, amountCentavos);

      // The recipient's own record, or a recipient with no account to confirm it, counts straight away.
      const status: 'pending' | 'confirmed' =
        viewer.memberId === data.toMemberId || to.userId === null ? 'confirmed' : 'pending';
      const now = new Date();
      await tx.insert(payments).values({
        id: data.id,
        groupId: input.groupId,
        fromMemberId: data.fromMemberId,
        toMemberId: data.toMemberId,
        amountCentavos,
        currency: CURRENCY,
        status,
        referenceNo: data.referenceNo,
        proofPublicId: input.proofPublicId,
        note: data.note,
        createdByMemberId: viewer.memberId,
        createdAt: now,
        resolvedAt: status === 'confirmed' ? now : null,
      });
      await recordEvent(tx, {
        groupId: input.groupId,
        actorMemberId: viewer.memberId,
        entityType: 'payment',
        entityId: data.id,
        type: 'payment_recorded',
        payload: {
          payment: { fromName: from.name, toName: to.name, amountCentavos, currency: CURRENCY },
          status,
        },
      });
      return { id: data.id, status };
    });
  } catch (err) {
    // A double tap that raced past the first check: the other request already created it.
    if (isUniqueViolation(err)) {
      const winner = await existingCreate(db, data.id, input.groupId, viewer.memberId);
      if (winner) return winner;
    }
    throw err;
  }
}

type Resolution = 'confirmed' | 'rejected' | 'cancelled';

async function resolvePending(
  db: Db,
  input: { actorUserId: string; groupId: string; paymentId: string },
  to: Resolution,
  allowed: (row: PaymentRow, memberId: string) => boolean,
  deniedMessage: string,
  eventType: 'payment_confirmed' | 'payment_rejected' | 'payment_cancelled',
): Promise<void> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findPayment(db, input.groupId, input.paymentId);
  if (!allowed(row, viewer.memberId)) throw new DomainError('FORBIDDEN', deniedMessage);
  const snapshot = await snapshotOf(db, row);
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(payments)
      .set({ status: to, resolvedAt: new Date() })
      .where(and(eq(payments.id, row.id), eq(payments.status, 'pending')))
      .returning({ id: payments.id });
    if (updated.length === 0) {
      const [current] = await tx.select({ status: payments.status }).from(payments).where(eq(payments.id, row.id));
      const status = current?.status;
      throw new DomainError('CONFLICT', status && status !== 'pending' ? ALREADY[status] : 'Something went wrong. Try again.');
    }
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: viewer.memberId,
      entityType: 'payment',
      entityId: row.id,
      type: eventType,
      payload: { payment: snapshot },
    });
  });
}

type PaymentAction = { actorUserId: string; groupId: string; paymentId: string };

export const confirmPayment = (db: Db, input: PaymentAction) =>
  resolvePending(
    db,
    input,
    'confirmed',
    (row, me) => row.toMemberId === me,
    'Only the person who received this payment can do that.',
    'payment_confirmed',
  );

export const rejectPayment = (db: Db, input: PaymentAction) =>
  resolvePending(
    db,
    input,
    'rejected',
    (row, me) => row.toMemberId === me,
    'Only the person who received this payment can do that.',
    'payment_rejected',
  );

export const cancelPayment = (db: Db, input: PaymentAction) =>
  resolvePending(
    db,
    input,
    'cancelled',
    (row, me) => row.createdByMemberId === me,
    'Only the person who recorded this payment can cancel it.',
    'payment_cancelled',
  );

/** Who may undo: the recipient, or the person who logged it while the recipient has no account. */
function undoPermission(row: PaymentRow, memberId: string, recipientHasAccount: boolean): string | null {
  if (recipientHasAccount) {
    return row.toMemberId === memberId ? null : 'Only the person who received this payment can undo it.';
  }
  return row.createdByMemberId === memberId ? null : 'Only the person who recorded this payment can undo it.';
}

/** The reason a payment can't be undone right now, or null when it can. Used by undoPayment and the detail view. */
function undoBlock(
  row: PaymentRow,
  memberId: string,
  people: Map<string, { name: string; userId: string | null; leftAt: Date | null }>,
  undone: boolean,
): { code: 'FORBIDDEN' | 'CONFLICT'; message: string } | null {
  if (row.reversalOfPaymentId !== null) return { code: 'CONFLICT', message: "This payment can't be undone." };
  const denied = undoPermission(row, memberId, people.get(row.toMemberId)!.userId !== null);
  if (denied) return { code: 'FORBIDDEN', message: denied };
  if (row.status !== 'confirmed') return { code: 'CONFLICT', message: 'Only confirmed payments can be undone.' };
  if (undone) return { code: 'CONFLICT', message: 'This payment was already undone.' };
  const payer = people.get(row.fromMemberId)!;
  if (payer.leftAt) {
    return { code: 'CONFLICT', message: `${payer.name} has left the group, so this payment can't be undone.` };
  }
  return null;
}

export async function undoPayment(db: Db, input: PaymentAction): Promise<{ reversalId: string }> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findPayment(db, input.groupId, input.paymentId);
  const people = await memberInfo(db, [row.fromMemberId, row.toMemberId]);
  const block = undoBlock(row, viewer.memberId, people, (await findReversal(db, row.id)) !== null);
  if (block) throw new DomainError(block.code, block.message);

  const snapshot = await snapshotOf(db, row);
  const reversalId = crypto.randomUUID();
  try {
    await db.transaction(async (tx) => {
      const now = new Date();
      await tx.insert(payments).values({
        id: reversalId,
        groupId: row.groupId,
        fromMemberId: row.fromMemberId,
        toMemberId: row.toMemberId,
        amountCentavos: row.amountCentavos,
        currency: row.currency,
        status: 'confirmed',
        reversalOfPaymentId: row.id,
        createdByMemberId: viewer.memberId,
        createdAt: now,
        resolvedAt: now,
      });
      await recordEvent(tx, {
        groupId: input.groupId,
        actorMemberId: viewer.memberId,
        entityType: 'payment',
        entityId: row.id,
        type: 'payment_undone',
        payload: { payment: snapshot },
      });
    });
  } catch (err) {
    if (isUniqueViolationOn(err, 'payments_reversal_uq')) throw alreadyUndone();
    throw err;
  }
  return { reversalId };
}

export async function getPaymentDetail(
  db: Db,
  input: { actorUserId: string; groupId: string; paymentId: string },
): Promise<PaymentDetail> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findPayment(db, input.groupId, input.paymentId);
  const reversal = await findReversal(db, row.id);
  const people = await memberInfo(db, [
    row.fromMemberId,
    row.toMemberId,
    row.createdByMemberId,
    ...(reversal ? [reversal.createdByMemberId] : []),
  ]);
  const undone = reversal !== null;
  const pending = row.status === 'pending';
  return {
    id: row.id,
    from: { id: row.fromMemberId, name: people.get(row.fromMemberId)!.name },
    to: { id: row.toMemberId, name: people.get(row.toMemberId)!.name },
    amountCentavos: row.amountCentavos,
    currency: row.currency,
    status: row.status,
    undone,
    undoneBy: reversal ? { id: reversal.createdByMemberId, name: people.get(reversal.createdByMemberId)!.name } : null,
    isReversal: row.reversalOfPaymentId !== null,
    referenceNo: row.referenceNo,
    note: row.note,
    hasProof: row.proofPublicId !== null,
    recordedBy: people.get(row.createdByMemberId)!.name,
    recordedByMemberId: row.createdByMemberId,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
    can: {
      confirm: pending && row.toMemberId === viewer.memberId,
      reject: pending && row.toMemberId === viewer.memberId,
      cancel: pending && row.createdByMemberId === viewer.memberId,
      undo: undoBlock(row, viewer.memberId, people, undone) === null,
    },
  };
}

export async function listPayments(
  db: Db,
  input: { actorUserId: string; groupId: string; limit?: number },
): Promise<PaymentListItem[]> {
  await requireMembership(db, input.groupId, input.actorUserId);
  const from = alias(groupMembers, 'from_member');
  const to = alias(groupMembers, 'to_member');
  const reversal = alias(payments, 'reversal');
  const rows = await db
    .select({
      id: payments.id,
      fromMemberId: payments.fromMemberId,
      toMemberId: payments.toMemberId,
      fromName: from.displayName,
      toName: to.displayName,
      amountCentavos: payments.amountCentavos,
      currency: payments.currency,
      status: payments.status,
      createdAt: payments.createdAt,
      undone: exists(db.select({ id: reversal.id }).from(reversal).where(eq(reversal.reversalOfPaymentId, payments.id))),
    })
    .from(payments)
    .innerJoin(from, eq(from.id, payments.fromMemberId))
    .innerJoin(to, eq(to.id, payments.toMemberId))
    .where(and(eq(payments.groupId, input.groupId), isNull(payments.reversalOfPaymentId)))
    .orderBy(desc(payments.createdAt), desc(payments.id))
    .limit(input.limit ?? 20);
  return rows.map((r) => ({ ...r, undone: Boolean(r.undone), createdAt: r.createdAt.toISOString() }));
}

export async function getProofLocation(
  db: Db,
  input: { actorUserId: string; groupId: string; paymentId: string },
): Promise<string | null> {
  await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findPayment(db, input.groupId, input.paymentId);
  return row.proofPublicId;
}
