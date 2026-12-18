import { and, asc, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { expenses, expenseSplits, groupMembers } from '@/db/schema';
import { isUniqueViolation } from '@/db/errors';
import type { Db } from '@/db/types';
import type { ExpenseSnapshot } from '@/features/activity/events';
import { recordEvent } from '@/features/activity/record';
import { requireMembership } from '@/features/members/membership';
import { DomainError } from '@/lib/errors';
import { amountSchema } from '@/lib/money';
import { parseOrInvalid } from '@/lib/parse';
import { exactEntries, expenseInputSchema, type ExpenseMode } from './input';
import { disputeBlock } from './disputes';
import { findFixer, findLiveExpense, notFound } from './lookup';
import { splitEqually, type SplitAmount } from './split';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DUPLICATE_WINDOW = sql`now() - interval '30 minutes'`;

const forbidden = () => new DomainError('FORBIDDEN', 'Only the person who added this expense can change it.');
const stale = () =>
  new DomainError('CONFLICT', 'Someone changed this expense while you were editing. Reload to see the latest.');
const goneMember = () => new DomainError('INVALID', "That person isn't in this group anymore.");

export type DuplicateMatch = {
  creatorName: string;
  isYou: boolean;
  totalCentavos: number;
  currency: string;
  description: string;
  createdAt: Date;
};

export type ExpenseDetail = {
  id: string;
  description: string;
  totalCentavos: number;
  currency: string;
  mode: ExpenseMode;
  payer: { id: string; name: string };
  splits: Array<{
    memberId: string;
    name: string;
    amountCentavos: number;
    disputed: boolean;
    disputeReason: string | null;
  }>;
  occurredOn: string;
  dueOn: string | null;
  createdBy: { memberId: string; name: string };
  canEdit: boolean;
  canDelete: boolean;
  /** Who can edit it right now (the creator, or the payer once the creator left), or null if nobody. */
  fixerName: string | null;
  viewerCanDispute: boolean;
  viewerHasDispute: boolean;
  updatedAt: string;
};

export type ExpenseListItem = {
  id: string;
  description: string;
  totalCentavos: number;
  currency: string;
  payerName: string;
  occurredOn: string;
  dueOn: string | null;
  viewerShare: { kind: 'owe' | 'lent' | 'none'; amountCentavos: number };
};

type Member = { id: string; displayName: string };

async function activeMembers(db: Db, groupId: string): Promise<Member[]> {
  return db
    .select({ id: groupMembers.id, displayName: groupMembers.displayName })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), isNull(groupMembers.leftAt)))
    .orderBy(asc(groupMembers.joinedAt), asc(groupMembers.id));
}

/** Validates the input against the group's active members and works out the splits. */
async function prepare(db: Db, groupId: string, data: unknown) {
  const input = parseOrInvalid(expenseInputSchema, data);
  const totalCentavos = amountSchema.parse(input.amount);
  const members = await activeMembers(db, groupId);
  const ids = new Set(members.map((m) => m.id));
  const inOrder = (wanted: Set<string>) => members.filter((m) => wanted.has(m.id)).map((m) => m.id);

  let splits: SplitAmount[];
  let splitType: 'equal' | 'exact';
  if (input.mode === 'equal') {
    const wanted = new Set(input.participantIds);
    if ([...wanted].some((id) => !ids.has(id))) throw goneMember();
    splits = splitEqually(totalCentavos, inOrder(wanted));
    splitType = 'equal';
  } else if (input.mode === 'exact') {
    const entries = exactEntries(input.exactAmounts) ?? [];
    if (entries.some((e) => !ids.has(e.memberId))) throw goneMember();
    const byId = new Map(entries.map((e) => [e.memberId, e.amountCentavos]));
    splits = inOrder(new Set(byId.keys())).map((memberId) => ({ memberId, amountCentavos: byId.get(memberId)! }));
    splitType = 'exact';
  } else {
    if (!ids.has(input.debtorMemberId!)) throw goneMember();
    splits = [{ memberId: input.debtorMemberId!, amountCentavos: totalCentavos }];
    splitType = 'exact';
  }
  if (!ids.has(input.payerMemberId)) throw goneMember();

  const names = new Map(members.map((m) => [m.id, m.displayName]));
  const snapshot: ExpenseSnapshot = {
    description: input.description,
    totalCentavos,
    currency: 'PHP',
    payerName: names.get(input.payerMemberId)!,
    splits: splits.map((s) => ({ name: names.get(s.memberId)!, amountCentavos: s.amountCentavos })),
    occurredOn: input.occurredOn,
    dueOn: input.dueOn,
  };
  return { input, totalCentavos, splits, splitType, snapshot };
}

/** Snapshot of a stored expense, with names of everyone involved (members who left included). */
async function snapshotOf(db: Db, row: typeof expenses.$inferSelect): Promise<ExpenseSnapshot> {
  const payer = alias(groupMembers, 'payer');
  const [p] = await db.select({ name: payer.displayName }).from(payer).where(eq(payer.id, row.payerMemberId));
  const splits = await db
    .select({ name: groupMembers.displayName, amountCentavos: expenseSplits.amountCentavos })
    .from(expenseSplits)
    .innerJoin(groupMembers, eq(groupMembers.id, expenseSplits.memberId))
    .where(eq(expenseSplits.expenseId, row.id))
    .orderBy(asc(groupMembers.joinedAt), asc(groupMembers.id));
  return {
    description: row.description,
    totalCentavos: row.totalCentavos,
    currency: row.currency,
    payerName: p.name,
    splits,
    occurredOn: row.occurredOn,
    dueOn: row.dueOn,
  };
}

async function existingCreate(db: Db, expenseId: string, groupId: string, memberId: string) {
  const [row] = await db
    .select({ groupId: expenses.groupId, createdBy: expenses.createdByMemberId })
    .from(expenses)
    .where(eq(expenses.id, expenseId));
  if (!row) return null;
  if (row.groupId === groupId && row.createdBy === memberId) return { status: 'created' as const, expenseId };
  throw new DomainError('CONFLICT', 'Something went wrong. Try again.');
}

/** The creator edits; once the creator has left, the payer can, if they are an active signed-in member. */
export async function canEditExpense(
  db: Db,
  row: { createdByMemberId: string; payerMemberId: string },
  viewerMemberId: string,
): Promise<boolean> {
  if (row.createdByMemberId === viewerMemberId) return true;
  if (row.payerMemberId !== viewerMemberId) return false;
  const [creator] = await db
    .select({ leftAt: groupMembers.leftAt })
    .from(groupMembers)
    .where(eq(groupMembers.id, row.createdByMemberId));
  if (!creator?.leftAt) return false;
  const [payer] = await db
    .select({ userId: groupMembers.userId, leftAt: groupMembers.leftAt })
    .from(groupMembers)
    .where(eq(groupMembers.id, viewerMemberId));
  return Boolean(payer?.userId) && !payer.leftAt;
}

export async function createExpense(
  db: Db,
  input: { actorUserId: string; groupId: string; expenseId: string; data: unknown; confirmDuplicate: boolean },
): Promise<{ status: 'created'; expenseId: string } | { status: 'possible_duplicate'; match: DuplicateMatch }> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  if (!UUID.test(input.expenseId)) throw notFound();
  const again = await existingCreate(db, input.expenseId, input.groupId, viewer.memberId);
  if (again) return again;

  const { input: data, totalCentavos, splits, splitType, snapshot } = await prepare(db, input.groupId, input.data);

  if (!input.confirmDuplicate) {
    const creator = alias(groupMembers, 'creator');
    const [match] = await db
      .select({
        creatorId: expenses.createdByMemberId,
        creatorName: creator.displayName,
        totalCentavos: expenses.totalCentavos,
        currency: expenses.currency,
        description: expenses.description,
        createdAt: expenses.createdAt,
      })
      .from(expenses)
      .innerJoin(creator, eq(creator.id, expenses.createdByMemberId))
      .where(
        and(
          eq(expenses.groupId, input.groupId),
          isNull(expenses.deletedAt),
          eq(expenses.totalCentavos, totalCentavos),
          eq(expenses.currency, 'PHP'),
          gt(expenses.createdAt, DUPLICATE_WINDOW),
        ),
      )
      .orderBy(desc(expenses.createdAt))
      .limit(1);
    if (match) {
      const { creatorId, ...rest } = match;
      return { status: 'possible_duplicate', match: { ...rest, isYou: creatorId === viewer.memberId } };
    }
  }

  try {
    await db.transaction(async (tx) => {
      const now = new Date();
      await tx.insert(expenses).values({
        id: input.expenseId,
        groupId: input.groupId,
        payerMemberId: data.payerMemberId,
        description: data.description,
        totalCentavos,
        splitType,
        occurredOn: data.occurredOn,
        dueOn: data.dueOn,
        createdByMemberId: viewer.memberId,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(expenseSplits).values(splits.map((s) => ({ expenseId: input.expenseId, ...s })));
      await recordEvent(tx, {
        groupId: input.groupId,
        actorMemberId: viewer.memberId,
        entityType: 'expense',
        entityId: input.expenseId,
        type: 'expense_created',
        payload: { expense: snapshot },
      });
    });
  } catch (err) {
    // A double tap that raced past the first check: the other request already created it.
    if (isUniqueViolation(err)) {
      const winner = await existingCreate(db, input.expenseId, input.groupId, viewer.memberId);
      if (winner) return winner;
    }
    throw err;
  }
  return { status: 'created', expenseId: input.expenseId };
}

export async function updateExpense(
  db: Db,
  input: { actorUserId: string; groupId: string; expenseId: string; data: unknown; expectedUpdatedAt: string },
): Promise<void> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findLiveExpense(db, input.groupId, input.expenseId);
  if (!(await canEditExpense(db, row, viewer.memberId))) throw forbidden();
  const expected = new Date(input.expectedUpdatedAt);
  if (Number.isNaN(expected.getTime()) || row.updatedAt.getTime() !== expected.getTime()) throw stale();

  const before = await snapshotOf(db, row);
  const { input: data, totalCentavos, splits, splitType, snapshot } = await prepare(db, input.groupId, input.data);

  await db.transaction(async (tx) => {
    // Updated timestamps are written from JS (millisecond precision) so this comparison is exact.
    const updated = await tx
      .update(expenses)
      .set({
        payerMemberId: data.payerMemberId,
        description: data.description,
        totalCentavos,
        splitType,
        occurredOn: data.occurredOn,
        dueOn: data.dueOn,
        updatedAt: new Date(Math.max(Date.now(), expected.getTime() + 1)),
      })
      .where(and(eq(expenses.id, row.id), eq(expenses.updatedAt, expected), isNull(expenses.deletedAt)))
      .returning({ id: expenses.id });
    if (updated.length === 0) throw stale();
    // A dispute survives only while that member's share amount is unchanged.
    const old = await tx
      .select({
        memberId: expenseSplits.memberId,
        name: groupMembers.displayName,
        amountCentavos: expenseSplits.amountCentavos,
        disputedAt: expenseSplits.disputedAt,
        disputeReason: expenseSplits.disputeReason,
      })
      .from(expenseSplits)
      .innerJoin(groupMembers, eq(groupMembers.id, expenseSplits.memberId))
      .where(eq(expenseSplits.expenseId, row.id));
    const next = new Map(splits.map((s) => [s.memberId, s.amountCentavos]));
    const kept = new Map<string, { disputedAt: Date; disputeReason: string | null }>();
    const cleared: string[] = [];
    for (const o of old) {
      if (!o.disputedAt) continue;
      if (next.get(o.memberId) === o.amountCentavos) kept.set(o.memberId, { disputedAt: o.disputedAt, disputeReason: o.disputeReason });
      else cleared.push(o.name);
    }
    await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, row.id));
    await tx
      .insert(expenseSplits)
      .values(splits.map((s) => ({ expenseId: row.id, ...s, ...kept.get(s.memberId) })));
    for (const name of cleared) {
      await recordEvent(tx, {
        groupId: input.groupId,
        actorMemberId: viewer.memberId,
        entityType: 'expense',
        entityId: row.id,
        type: 'dispute_cleared',
        payload: { description: data.description, name },
      });
    }
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: viewer.memberId,
      entityType: 'expense',
      entityId: row.id,
      type: 'expense_updated',
      payload: { before, after: snapshot },
    });
  });
}

export async function deleteExpense(
  db: Db,
  input: { actorUserId: string; groupId: string; expenseId: string },
): Promise<void> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findLiveExpense(db, input.groupId, input.expenseId);
  if (row.createdByMemberId !== viewer.memberId) throw forbidden();
  const snapshot = await snapshotOf(db, row);
  await db.transaction(async (tx) => {
    const deleted = await tx
      .update(expenses)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(expenses.id, row.id), isNull(expenses.deletedAt)))
      .returning({ id: expenses.id });
    if (deleted.length === 0) throw notFound();
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: viewer.memberId,
      entityType: 'expense',
      entityId: row.id,
      type: 'expense_deleted',
      payload: { expense: snapshot },
    });
  });
}

function modeOf(splitType: 'equal' | 'exact', payerId: string, splitMemberIds: string[]): ExpenseMode {
  if (splitType === 'equal') return 'equal';
  return splitMemberIds.length === 1 && splitMemberIds[0] !== payerId ? 'iou' : 'exact';
}

export async function getExpenseDetail(
  db: Db,
  input: { actorUserId: string; groupId: string; expenseId: string },
): Promise<ExpenseDetail> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const row = await findLiveExpense(db, input.groupId, input.expenseId);
  const people = await db
    .select({ id: groupMembers.id, name: groupMembers.displayName })
    .from(groupMembers)
    .where(inArray(groupMembers.id, [row.payerMemberId, row.createdByMemberId]));
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const splits = await db
    .select({
      memberId: expenseSplits.memberId,
      name: groupMembers.displayName,
      amountCentavos: expenseSplits.amountCentavos,
      disputedAt: expenseSplits.disputedAt,
      disputeReason: expenseSplits.disputeReason,
    })
    .from(expenseSplits)
    .innerJoin(groupMembers, eq(groupMembers.id, expenseSplits.memberId))
    .where(eq(expenseSplits.expenseId, row.id))
    .orderBy(asc(groupMembers.joinedAt), asc(groupMembers.id));
  const [payerRow] = await db
    .select({ leftAt: groupMembers.leftAt })
    .from(groupMembers)
    .where(eq(groupMembers.id, row.payerMemberId));
  const fixer = await findFixer(db, row);
  const mine = splits.find((s) => s.memberId === viewer.memberId) ?? null;
  const viewerCanDispute =
    disputeBlock({
      viewerMemberId: viewer.memberId,
      createdByMemberId: row.createdByMemberId,
      payerMemberId: row.payerMemberId,
      payerName: nameOf.get(row.payerMemberId)!,
      payerLeft: payerRow.leftAt !== null,
      hasFixer: fixer !== null,
      share: mine,
    }) === null;
  return {
    id: row.id,
    description: row.description,
    totalCentavos: row.totalCentavos,
    currency: row.currency,
    mode: modeOf(row.splitType, row.payerMemberId, splits.map((s) => s.memberId)),
    payer: { id: row.payerMemberId, name: nameOf.get(row.payerMemberId)! },
    splits: splits.map(({ disputedAt, ...s }) => ({ ...s, disputed: disputedAt !== null })),
    occurredOn: row.occurredOn,
    dueOn: row.dueOn,
    createdBy: { memberId: row.createdByMemberId, name: nameOf.get(row.createdByMemberId)! },
    canEdit: await canEditExpense(db, row, viewer.memberId),
    canDelete: row.createdByMemberId === viewer.memberId,
    fixerName: fixer?.name ?? null,
    viewerCanDispute,
    viewerHasDispute: Boolean(mine?.disputedAt),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listExpenses(
  db: Db,
  input: { actorUserId: string; groupId: string; limit?: number },
): Promise<ExpenseListItem[]> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const payer = alias(groupMembers, 'payer');
  const mine = alias(expenseSplits, 'mine');
  const rows = await db
    .select({
      id: expenses.id,
      description: expenses.description,
      totalCentavos: expenses.totalCentavos,
      currency: expenses.currency,
      payerId: expenses.payerMemberId,
      payerName: payer.displayName,
      occurredOn: expenses.occurredOn,
      dueOn: expenses.dueOn,
      myShare: mine.amountCentavos,
    })
    .from(expenses)
    .innerJoin(payer, eq(payer.id, expenses.payerMemberId))
    .leftJoin(mine, and(eq(mine.expenseId, expenses.id), eq(mine.memberId, viewer.memberId)))
    .where(and(eq(expenses.groupId, input.groupId), isNull(expenses.deletedAt)))
    .orderBy(desc(expenses.occurredOn), desc(expenses.createdAt))
    .limit(input.limit ?? 20);
  return rows.map(({ payerId, myShare, ...r }) => {
    let viewerShare: ExpenseListItem['viewerShare'] = { kind: 'none', amountCentavos: 0 };
    if (payerId === viewer.memberId) viewerShare = { kind: 'lent', amountCentavos: r.totalCentavos - (myShare ?? 0) };
    else if (myShare !== null) viewerShare = { kind: 'owe', amountCentavos: myShare };
    return { ...r, viewerShare };
  });
}
