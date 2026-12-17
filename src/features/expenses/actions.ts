'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { duplicateMessage } from '@/features/activity/describe';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import type { ExpenseInput } from './input';
import { createExpense, deleteExpense, updateExpense } from './service';

const BAD_INPUT = 'Something went wrong. Try again.';

function revalidateExpense(groupId: string, expenseId: string) {
  revalidatePath('/');
  revalidatePath(`/groups/${groupId}`);
  revalidatePath(`/groups/${groupId}/expenses`);
  revalidatePath(`/groups/${groupId}/expenses/${expenseId}`);
}

export async function createExpenseAction(
  groupId: string,
  expenseId: string,
  data: ExpenseInput,
  confirmDuplicate: boolean,
): Promise<
  ActionResult<{ status: 'created'; expenseId: string } | { status: 'possible_duplicate'; message: string }>
> {
  const user = await requireUser();
  return runAction(async () => {
    if (
      typeof groupId !== 'string' ||
      typeof expenseId !== 'string' ||
      typeof confirmDuplicate !== 'boolean'
    ) {
      throw new Error(BAD_INPUT);
    }
    const result = await createExpense(db, {
      actorUserId: user.id,
      groupId,
      expenseId,
      data,
      confirmDuplicate,
    });
    if (result.status === 'possible_duplicate') {
      return {
        status: 'possible_duplicate' as const,
        message: duplicateMessage(result.match, new Date()),
      };
    }
    revalidateExpense(groupId, result.expenseId);
    return result;
  });
}

export async function updateExpenseAction(
  groupId: string,
  expenseId: string,
  data: ExpenseInput,
  expectedUpdatedAt: string,
): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (
      typeof groupId !== 'string' ||
      typeof expenseId !== 'string' ||
      typeof expectedUpdatedAt !== 'string'
    ) {
      throw new Error(BAD_INPUT);
    }
    await updateExpense(db, {
      actorUserId: user.id,
      groupId,
      expenseId,
      data,
      expectedUpdatedAt,
    });
    revalidateExpense(groupId, expenseId);
    return null;
  });
}

export async function deleteExpenseAction(groupId: string, expenseId: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof expenseId !== 'string') throw new Error(BAD_INPUT);
    await deleteExpense(db, { actorUserId: user.id, groupId, expenseId });
    revalidateExpense(groupId, expenseId);
    return null;
  });
}
