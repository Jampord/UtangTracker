'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import { disputeShare, withdrawDispute } from './disputes';

const BAD_INPUT = 'Something went wrong. Try again.';

function revalidateDispute(groupId: string, expenseId: string) {
  revalidatePath('/');
  revalidatePath(`/groups/${groupId}`);
  revalidatePath(`/groups/${groupId}/expenses`);
  revalidatePath(`/groups/${groupId}/expenses/${expenseId}`);
  revalidatePath(`/groups/${groupId}/activity`);
}

export async function disputeShareAction(
  groupId: string,
  expenseId: string,
  reason: string,
): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof expenseId !== 'string' || typeof reason !== 'string') {
      throw new Error(BAD_INPUT);
    }
    await disputeShare(db, { actorUserId: user.id, groupId, expenseId, reason });
    revalidateDispute(groupId, expenseId);
    return null;
  });
}

export async function withdrawDisputeAction(groupId: string, expenseId: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof expenseId !== 'string') throw new Error(BAD_INPUT);
    await withdrawDispute(db, { actorUserId: user.id, groupId, expenseId });
    revalidateDispute(groupId, expenseId);
    return null;
  });
}
