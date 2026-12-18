import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { expenses, expenseSplits, groupMembers, payments } from '@/db/schema';
import type { Db } from '@/db/types';
import { canEditExpense } from '@/features/expenses/service';
import { requireMembership } from '@/features/members/membership';

export type WaitingItem =
  | {
      kind: 'confirm_payment';
      paymentId: string;
      fromMemberId: string;
      fromName: string;
      amountCentavos: number;
      currency: string;
      createdAt: string;
    }
  | { kind: 'dispute'; expenseId: string; description: string; disputerName: string; reason: string };

/** Payments waiting on the viewer to confirm (oldest first), then open disputes on live expenses the viewer can edit. */
export async function listWaiting(
  db: Db,
  input: { actorUserId: string; groupId: string },
): Promise<WaitingItem[]> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);

  const pending = await db
    .select({
      paymentId: payments.id,
      fromMemberId: payments.fromMemberId,
      fromName: groupMembers.displayName,
      amountCentavos: payments.amountCentavos,
      currency: payments.currency,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .innerJoin(groupMembers, eq(groupMembers.id, payments.fromMemberId))
    .where(
      and(
        eq(payments.groupId, input.groupId),
        eq(payments.toMemberId, viewer.memberId),
        eq(payments.status, 'pending'),
      ),
    )
    .orderBy(asc(payments.createdAt), asc(payments.id));

  const disputer = alias(groupMembers, 'disputer');
  const disputed = await db
    .select({
      expenseId: expenses.id,
      description: expenses.description,
      createdByMemberId: expenses.createdByMemberId,
      payerMemberId: expenses.payerMemberId,
      disputerName: disputer.displayName,
      reason: expenseSplits.disputeReason,
    })
    .from(expenseSplits)
    .innerJoin(expenses, eq(expenses.id, expenseSplits.expenseId))
    .innerJoin(disputer, eq(disputer.id, expenseSplits.memberId))
    .where(
      and(
        eq(expenses.groupId, input.groupId),
        isNull(expenses.deletedAt),
        isNotNull(expenseSplits.disputedAt),
        or(eq(expenses.createdByMemberId, viewer.memberId), eq(expenses.payerMemberId, viewer.memberId)),
      ),
    )
    .orderBy(asc(expenseSplits.disputedAt), asc(expenseSplits.id));

  const items: WaitingItem[] = pending.map((p) => ({
    kind: 'confirm_payment',
    paymentId: p.paymentId,
    fromMemberId: p.fromMemberId,
    fromName: p.fromName,
    amountCentavos: p.amountCentavos,
    currency: p.currency,
    createdAt: p.createdAt.toISOString(),
  }));
  for (const d of disputed) {
    if (!(await canEditExpense(db, d, viewer.memberId))) continue;
    items.push({
      kind: 'dispute',
      expenseId: d.expenseId,
      description: d.description,
      disputerName: d.disputerName,
      reason: d.reason ?? '',
    });
  }
  return items;
}
