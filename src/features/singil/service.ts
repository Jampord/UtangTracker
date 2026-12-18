import { and, eq, inArray, isNull } from 'drizzle-orm';
import { expenses, expenseSplits, groupMembers, payments } from '@/db/schema';
import type { Db } from '@/db/types';
import { getPayables } from '@/features/balances/service';
import { getAppUrl } from '@/env';
import { getGroupView, listGroupsForUser } from '@/features/groups/service';
import { todayInManila } from '@/lib/dates';
import { buildSingilMessage } from './message';
import { sinceLastEven, type PairEntry } from './walk';

export type Singil = { groupId: string; groupName: string; memberId: string; name: string; text: string };

type Built = Singil & { userId: string | null };

async function pairEntries(db: Db, groupId: string, a: string, b: string): Promise<PairEntry[]> {
  const shares = await db
    .select({
      id: expenseSplits.id,
      expenseId: expenses.id,
      description: expenses.description,
      dueOn: expenses.dueOn,
      at: expenses.createdAt,
      payerMemberId: expenses.payerMemberId,
      memberId: expenseSplits.memberId,
      amountCentavos: expenseSplits.amountCentavos,
    })
    .from(expenseSplits)
    .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
    .where(
      and(
        eq(expenses.groupId, groupId),
        isNull(expenses.deletedAt),
        isNull(expenseSplits.disputedAt),
        eq(expenses.currency, 'PHP'),
        inArray(expenses.payerMemberId, [a, b]),
        inArray(expenseSplits.memberId, [a, b]),
      ),
    );
  const paid = await db
    .select({
      id: payments.id,
      from: payments.fromMemberId,
      to: payments.toMemberId,
      amountCentavos: payments.amountCentavos,
      reversalOf: payments.reversalOfPaymentId,
      createdAt: payments.createdAt,
      resolvedAt: payments.resolvedAt,
    })
    .from(payments)
    .where(
      and(
        eq(payments.groupId, groupId),
        eq(payments.status, 'confirmed'),
        eq(payments.currency, 'PHP'),
        inArray(payments.fromMemberId, [a, b]),
        inArray(payments.toMemberId, [a, b]),
      ),
    );
  return [
    ...shares
      .filter((s) => s.payerMemberId !== s.memberId)
      .map((s): PairEntry => ({
        kind: 'share',
        id: s.id,
        at: s.at,
        debtor: s.memberId,
        creditor: s.payerMemberId,
        amountCentavos: s.amountCentavos,
        expenseId: s.expenseId,
        description: s.description,
        dueOn: s.dueOn,
      })),
    ...paid.map((p): PairEntry => ({
      kind: 'payment',
      id: p.id,
      at: p.resolvedAt ?? p.createdAt,
      from: p.from,
      to: p.to,
      amountCentavos: p.amountCentavos,
      reversalOf: p.reversalOf,
    })),
  ];
}

async function buildForGroup(db: Db, actorUserId: string, groupId: string): Promise<Built[]> {
  const owedToMe = (await getPayables(db, { actorUserId, groupId })).filter(
    (p) => p.direction === 'receive' && p.currency === 'PHP',
  );
  if (owedToMe.length === 0) return [];
  const view = await getGroupView(db, { actorUserId, groupId });
  const accounts = await db
    .select({ id: groupMembers.id, userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId));
  const userOf = new Map(accounts.map((m) => [m.id, m.userId]));
  const appUrl = getAppUrl();
  const todayIso = todayInManila();

  const out: Built[] = [];
  for (const p of owedToMe) {
    const entries = await pairEntries(db, groupId, view.viewer.memberId, p.memberId);
    const { expenses: owed } = sinceLastEven(entries, p.memberId, view.viewer.memberId);
    const userId = userOf.get(p.memberId) ?? null;
    const link = userId ? `${appUrl}/groups/${groupId}` : `${appUrl}/join/${view.inviteToken}`;
    out.push({
      groupId,
      groupName: view.name,
      memberId: p.memberId,
      name: p.name,
      userId,
      text: buildSingilMessage({
        debtorName: p.name,
        groupName: view.name,
        amountCentavos: p.maxCentavos,
        expenses: owed,
        todayIso,
        link,
      }),
    });
  }
  return out;
}

const publicSingil = (b: Built): Singil => ({
  groupId: b.groupId,
  groupName: b.groupName,
  memberId: b.memberId,
  name: b.name,
  text: b.text,
});

/** One per member who owes the viewer in this group, after their pending payments. Keyed by memberId. */
export async function getGroupSingils(
  db: Db,
  input: { actorUserId: string; groupId: string },
): Promise<Map<string, Singil>> {
  const built = await buildForGroup(db, input.actorUserId, input.groupId);
  return new Map(built.map((b) => [b.memberId, publicSingil(b)]));
}

/** Per friend userId, one Singil per group where that friend owes the viewer. */
export async function getHomeSingils(db: Db, userId: string): Promise<Map<string, Singil[]>> {
  const out = new Map<string, Singil[]>();
  for (const g of await listGroupsForUser(db, userId)) {
    for (const b of await buildForGroup(db, userId, g.id)) {
      if (!b.userId) continue;
      const list = out.get(b.userId) ?? [];
      list.push(publicSingil(b));
      out.set(b.userId, list);
    }
  }
  return out;
}
