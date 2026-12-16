'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import { createGroup, renameGroup } from './service';

const BAD_INPUT = 'Something went wrong. Try again.';

export async function createGroupAction(name: string): Promise<ActionResult<{ groupId: string }>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof name !== 'string') throw new Error(BAD_INPUT);
    const { groupId } = await createGroup(db, { actorUserId: user.id, actorName: user.name, name });
    revalidatePath('/');
    return { groupId };
  });
}

export async function renameGroupAction(groupId: string, name: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof name !== 'string') throw new Error(BAD_INPUT);
    await renameGroup(db, { actorUserId: user.id, groupId, name });
    revalidatePath('/');
    revalidatePath(`/groups/${groupId}`);
    revalidatePath(`/groups/${groupId}/settings`);
    return null;
  });
}
