import { and, eq, inArray, isNull } from 'drizzle-orm';
import { expenses, groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const notFound = () => new DomainError('NOT_FOUND', 'Expense not found.');

/** Same as findLiveExpense, but holds the expense row until the transaction ends so an edit can't interleave. */
export async function lockLiveExpense(tx: Db, groupId: string, expenseId: string) {
  if (!UUID.test(expenseId)) throw notFound();
  const [row] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId), isNull(expenses.deletedAt)))
    .for('update');
  if (!row) throw notFound();
  return row;
}

/** Whoever can edit the expense right now: its creator, or once they've left, the payer if signed in and still here. */
export async function findFixer(
  db: Db,
  row: { createdByMemberId: string; payerMemberId: string },
): Promise<{ memberId: string; name: string } | null> {
  const people = await db
    .select({
      id: groupMembers.id,
      name: groupMembers.displayName,
      userId: groupMembers.userId,
      leftAt: groupMembers.leftAt,
    })
    .from(groupMembers)
    .where(inArray(groupMembers.id, [row.createdByMemberId, row.payerMemberId]));
  const creator = people.find((p) => p.id === row.createdByMemberId);
  if (creator && !creator.leftAt) return { memberId: creator.id, name: creator.name };
  const payer = people.find((p) => p.id === row.payerMemberId);
  if (payer && payer.userId && !payer.leftAt) return { memberId: payer.id, name: payer.name };
  return null;
}

export async function findLiveExpense(db: Db, groupId: string, expenseId: string) {
  if (!UUID.test(expenseId)) throw notFound();
  const [row] = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId), isNull(expenses.deletedAt)));
  if (!row) throw notFound();
  return row;
}
