import { and, eq, isNull } from 'drizzle-orm';
import { expenses } from '@/db/schema';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const notFound = () => new DomainError('NOT_FOUND', 'Expense not found.');

export async function findLiveExpense(db: Db, groupId: string, expenseId: string) {
  if (!UUID.test(expenseId)) throw notFound();
  const [row] = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId), isNull(expenses.deletedAt)));
  if (!row) throw notFound();
  return row;
}
