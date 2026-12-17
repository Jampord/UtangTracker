import { notFound } from 'next/navigation';
import { db } from '@/db/client';
import { DomainError } from '@/lib/errors';
import { getExpenseDetail, type ExpenseDetail } from './service';

export async function loadExpenseOrNotFound(
  actorUserId: string,
  groupId: string,
  expenseId: string,
): Promise<ExpenseDetail> {
  let detail: ExpenseDetail | null = null;
  try {
    detail = await getExpenseDetail(db, { actorUserId, groupId, expenseId });
  } catch (e) {
    if (!(e instanceof DomainError && e.code === 'NOT_FOUND')) throw e;
  }
  if (!detail) notFound();
  return detail;
}
