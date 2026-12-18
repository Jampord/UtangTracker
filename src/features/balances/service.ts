import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { expenses, expenseSplits, groupMembers, payments, user } from '@/db/schema';
import type { Db } from '@/db/types';
import { listGroupsForUser } from '@/features/groups/service';
import { requireMembership } from '@/features/members/membership';
import { listWaiting } from '@/features/waiting/service';
import {
  debtsFromPayments,
  debtsFromSplits,
  netPairs,
  payableCentavos,
  summarizeFor,
  type Debt,
  type PairBalance,
} from './compute';

export type Money = { amountCentavos: number; currency: string };
type Person = { id: string; name: string };

export type GroupBalances = {
  viewer: {
    owes: Array<Money & { memberId: string; name: string }>;
    owed: Array<Money & { memberId: string; name: string }>;
    pendingOut: Array<Money & { paymentId: string; toName: string }>;
  };
  everyone: Array<Money & { debtor: Person; creditor: Person }>;
};

export type HomeSummary = {
  groups: Array<{
    id: string;
    name: string;
    memberCount: number;
    youOwe: Money[];
    owedToYou: Money[];
    waitingCount: number;
  }>;
  friends: Array<{
    userId: string;
    name: string;
    youOwe: Money[];
    owesYou: Money[];
  }>;
};

/** Net pair balances per group: non-deleted, undisputed expenses, less confirmed payments (reversals add back). */
async function pairsByGroup(db: Db, groupIds: string[]): Promise<Map<string, PairBalance[]>> {
  const result = new Map<string, PairBalance[]>(groupIds.map((id) => [id, []]));
  if (groupIds.length === 0) return result;
  const disputed = sql<boolean>`${expenseSplits.disputedAt} is not null`;
  const rows = await db
    .select({
      groupId: expenses.groupId,
      payerMemberId: expenses.payerMemberId,
      memberId: expenseSplits.memberId,
      currency: expenses.currency,
      disputed,
      amountCentavos: sql<string>`sum(${expenseSplits.amountCentavos})`,
    })
    .from(expenseSplits)
    .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
    .where(and(inArray(expenses.groupId, groupIds), isNull(expenses.deletedAt)))
    .groupBy(expenses.groupId, expenses.payerMemberId, expenseSplits.memberId, expenses.currency, disputed);
  const debtsByGroup = new Map<string, Debt[]>(groupIds.map((id) => [id, []]));
  const splitsByGroup = new Map<string, Parameters<typeof debtsFromSplits>[0]>();
  for (const r of rows) {
    const list = splitsByGroup.get(r.groupId) ?? [];
    list.push({ ...r, amountCentavos: Number(r.amountCentavos) });
    splitsByGroup.set(r.groupId, list);
  }
  for (const [groupId, list] of splitsByGroup) debtsByGroup.get(groupId)!.push(...debtsFromSplits(list));

  const paid = await db
    .select({
      groupId: payments.groupId,
      fromMemberId: payments.fromMemberId,
      toMemberId: payments.toMemberId,
      amountCentavos: payments.amountCentavos,
      currency: payments.currency,
      reversalOfPaymentId: payments.reversalOfPaymentId,
    })
    .from(payments)
    .where(and(inArray(payments.groupId, groupIds), eq(payments.status, 'confirmed')));
  const paidByGroup = new Map<string, Parameters<typeof debtsFromPayments>[0]>();
  for (const p of paid) {
    const list = paidByGroup.get(p.groupId) ?? [];
    list.push({ ...p, isReversal: p.reversalOfPaymentId !== null });
    paidByGroup.set(p.groupId, list);
  }
  for (const [groupId, list] of paidByGroup) debtsByGroup.get(groupId)!.push(...debtsFromPayments(list));

  for (const [groupId, debts] of debtsByGroup) result.set(groupId, netPairs(debts));
  return result;
}

function addMoney(into: Map<string, number>, p: Money) {
  into.set(p.currency, (into.get(p.currency) ?? 0) + p.amountCentavos);
}

function toMoney(totals: Map<string, number>): Money[] {
  return [...totals]
    .filter(([, amount]) => amount > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amountCentavos]) => ({ amountCentavos, currency }));
}

export async function getGroupBalances(
  db: Db,
  input: { actorUserId: string; groupId: string },
): Promise<GroupBalances> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const pairs = (await pairsByGroup(db, [input.groupId])).get(input.groupId)!;
  const pending = await db
    .select({
      paymentId: payments.id,
      toName: groupMembers.displayName,
      amountCentavos: payments.amountCentavos,
      currency: payments.currency,
    })
    .from(payments)
    .innerJoin(groupMembers, eq(groupMembers.id, payments.toMemberId))
    .where(
      and(
        eq(payments.groupId, input.groupId),
        eq(payments.fromMemberId, viewer.memberId),
        eq(payments.status, 'pending'),
      ),
    )
    .orderBy(asc(payments.createdAt), asc(payments.id));
  const pendingOut = pending.map((p) => ({ ...p, currency: p.currency.trim() }));
  if (pairs.length === 0) return { viewer: { owes: [], owed: [], pendingOut }, everyone: [] };

  // Every member, including those who left, so old debts keep their names.
  const members = await db
    .select({ id: groupMembers.id, name: groupMembers.displayName })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, input.groupId));
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const person = (id: string): Person => ({ id, name: nameOf.get(id)! });

  const mine = summarizeFor(viewer.memberId, pairs);
  return {
    viewer: {
      owes: mine.owes.map((p) => ({
        memberId: p.creditor,
        name: nameOf.get(p.creditor)!,
        amountCentavos: p.amountCentavos,
        currency: p.currency,
      })),
      owed: mine.owed.map((p) => ({
        memberId: p.debtor,
        name: nameOf.get(p.debtor)!,
        amountCentavos: p.amountCentavos,
        currency: p.currency,
      })),
      pendingOut,
    },
    everyone: pairs.map((p) => ({
      debtor: person(p.debtor),
      creditor: person(p.creditor),
      amountCentavos: p.amountCentavos,
      currency: p.currency,
    })),
  };
}

async function pendingCentavos(
  db: Db,
  groupId: string,
  fromMemberId: string,
  toMemberId: string,
  currency: string,
): Promise<number> {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${payments.amountCentavos}), 0)` })
    .from(payments)
    .where(
      and(
        eq(payments.groupId, groupId),
        eq(payments.fromMemberId, fromMemberId),
        eq(payments.toMemberId, toMemberId),
        eq(payments.currency, currency),
        eq(payments.status, 'pending'),
      ),
    );
  return Number(row.total);
}

/** The most a payment from one member to another can be right now: what is owed, less their pending payments. */
export async function payableBetween(
  db: Db,
  groupId: string,
  fromMemberId: string,
  toMemberId: string,
  currency: string,
): Promise<number> {
  const pairs = (await pairsByGroup(db, [groupId])).get(groupId)!;
  const pending = await pendingCentavos(db, groupId, fromMemberId, toMemberId, currency);
  return payableCentavos(pairs, fromMemberId, toMemberId, currency, pending);
}

export type Payable = {
  memberId: string;
  name: string;
  direction: 'pay' | 'receive';
  maxCentavos: number;
  currency: string;
};

export async function getPayables(
  db: Db,
  input: { actorUserId: string; groupId: string },
): Promise<Payable[]> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const pairs = (await pairsByGroup(db, [input.groupId])).get(input.groupId)!;
  const mine = summarizeFor(viewer.memberId, pairs);
  if (mine.owes.length === 0 && mine.owed.length === 0) return [];

  const active = await db
    .select({ id: groupMembers.id, name: groupMembers.displayName })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, input.groupId), isNull(groupMembers.leftAt)));
  const nameOf = new Map(active.map((m) => [m.id, m.name]));

  const out: Payable[] = [];
  for (const p of mine.owes) {
    const name = nameOf.get(p.creditor);
    if (name === undefined) continue;
    const pending = await pendingCentavos(db, input.groupId, viewer.memberId, p.creditor, p.currency);
    const maxCentavos = payableCentavos(pairs, viewer.memberId, p.creditor, p.currency, pending);
    if (maxCentavos > 0) out.push({ memberId: p.creditor, name, direction: 'pay', maxCentavos, currency: p.currency });
  }
  for (const p of mine.owed) {
    const name = nameOf.get(p.debtor);
    if (name === undefined) continue;
    const pending = await pendingCentavos(db, input.groupId, p.debtor, viewer.memberId, p.currency);
    const maxCentavos = payableCentavos(pairs, p.debtor, viewer.memberId, p.currency, pending);
    if (maxCentavos > 0) out.push({ memberId: p.debtor, name, direction: 'receive', maxCentavos, currency: p.currency });
  }
  return out;
}

export async function isMemberSettled(db: Db, groupId: string, memberId: string): Promise<boolean> {
  const pairs = (await pairsByGroup(db, [groupId])).get(groupId)!;
  return !pairs.some((p) => p.debtor === memberId || p.creditor === memberId);
}

export async function getHomeSummary(db: Db, userId: string): Promise<HomeSummary> {
  const groupList = await listGroupsForUser(db, userId);
  if (groupList.length === 0) return { groups: [], friends: [] };
  const groupIds = groupList.map((g) => g.id);

  const members = await db
    .select({
      id: groupMembers.id,
      groupId: groupMembers.groupId,
      userId: groupMembers.userId,
      leftAt: groupMembers.leftAt,
      userName: user.name,
    })
    .from(groupMembers)
    .leftJoin(user, eq(user.id, groupMembers.userId))
    .where(inArray(groupMembers.groupId, groupIds));
  const memberById = new Map(members.map((m) => [m.id, m]));
  const myMemberIn = new Map(
    members.filter((m) => m.userId === userId && m.leftAt === null).map((m) => [m.groupId, m.id]),
  );

  const pairs = await pairsByGroup(db, groupIds);
  const friends = new Map<
    string,
    { name: string; youOwe: Map<string, number>; owesYou: Map<string, number> }
  >();
  const friend = (memberId: string) => {
    const m = memberById.get(memberId);
    if (!m?.userId || m.userId === userId) return null;
    let f = friends.get(m.userId);
    if (!f) {
      f = { name: m.userName ?? '', youOwe: new Map(), owesYou: new Map() };
      friends.set(m.userId, f);
    }
    return f;
  };

  const waitingCounts = new Map<string, number>();
  for (const g of groupList) {
    waitingCounts.set(g.id, (await listWaiting(db, { actorUserId: userId, groupId: g.id })).length);
  }

  const groupsOut = groupList.map((g) => {
    const me = myMemberIn.get(g.id)!;
    const { owes, owed } = summarizeFor(me, pairs.get(g.id) ?? []);
    const youOwe = new Map<string, number>();
    const owedToYou = new Map<string, number>();
    for (const p of owes) {
      addMoney(youOwe, p);
      const f = friend(p.creditor);
      if (f) addMoney(f.youOwe, p);
    }
    for (const p of owed) {
      addMoney(owedToYou, p);
      const f = friend(p.debtor);
      if (f) addMoney(f.owesYou, p);
    }
    return {
      ...g,
      youOwe: toMoney(youOwe),
      owedToYou: toMoney(owedToYou),
      waitingCount: waitingCounts.get(g.id) ?? 0,
    };
  });

  const friendsOut = [...friends]
    .map(([friendId, f]) => ({
      userId: friendId,
      name: f.name,
      youOwe: toMoney(f.youOwe),
      owesYou: toMoney(f.owesYou),
    }))
    .filter((f) => f.youOwe.length > 0 || f.owesYou.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId));
  return { groups: groupsOut, friends: friendsOut };
}
