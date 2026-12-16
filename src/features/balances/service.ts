import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { expenses, expenseSplits, groupMembers, user } from "@/db/schema";
import type { Db } from "@/db/types";
import { listGroupsForUser } from "@/features/groups/service";
import { requireMembership } from "@/features/members/membership";
import {
  debtsFromSplits,
  netPairs,
  summarizeFor,
  type PairBalance,
} from "./compute";

export type Money = { amountCentavos: number; currency: string };
type Person = { id: string; name: string };

export type GroupBalances = {
  viewer: {
    owes: Array<Money & { memberId: string; name: string }>;
    owed: Array<Money & { memberId: string; name: string }>;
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
  }>;
  friends: Array<{
    userId: string;
    name: string;
    youOwe: Money[];
    owesYou: Money[];
  }>;
};

/** Net pair balances per group, from non-deleted expenses with disputed shares left out. */
async function pairsByGroup(
  db: Db,
  groupIds: string[],
): Promise<Map<string, PairBalance[]>> {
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
    .groupBy(
      expenses.groupId,
      expenses.payerMemberId,
      expenseSplits.memberId,
      expenses.currency,
      disputed,
    );
  const byGroup = new Map<string, Parameters<typeof debtsFromSplits>[0]>();
  for (const r of rows) {
    const list = byGroup.get(r.groupId) ?? [];
    list.push({ ...r, amountCentavos: Number(r.amountCentavos) });
    byGroup.set(r.groupId, list);
  }
  for (const [groupId, list] of byGroup)
    result.set(groupId, netPairs(debtsFromSplits(list)));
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
  if (pairs.length === 0)
    return { viewer: { owes: [], owed: [] }, everyone: [] };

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
    },
    everyone: pairs.map((p) => ({
      debtor: person(p.debtor),
      creditor: person(p.creditor),
      amountCentavos: p.amountCentavos,
      currency: p.currency,
    })),
  };
}

export async function isMemberSettled(
  db: Db,
  groupId: string,
  memberId: string,
): Promise<boolean> {
  const pairs = (await pairsByGroup(db, [groupId])).get(groupId)!;
  return !pairs.some((p) => p.debtor === memberId || p.creditor === memberId);
}

export async function getHomeSummary(
  db: Db,
  userId: string,
): Promise<HomeSummary> {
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
    members
      .filter((m) => m.userId === userId && m.leftAt === null)
      .map((m) => [m.groupId, m.id]),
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
      f = { name: m.userName ?? "", youOwe: new Map(), owesYou: new Map() };
      friends.set(m.userId, f);
    }
    return f;
  };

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
    return { ...g, youOwe: toMoney(youOwe), owedToYou: toMoney(owedToYou) };
  });

  const friendsOut = [...friends]
    .map(([friendId, f]) => ({
      userId: friendId,
      name: f.name,
      youOwe: toMoney(f.youOwe),
      owesYou: toMoney(f.owesYou),
    }))
    .filter((f) => f.youOwe.length > 0 || f.owesYou.length > 0)
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId),
    );
  return { groups: groupsOut, friends: friendsOut };
}
