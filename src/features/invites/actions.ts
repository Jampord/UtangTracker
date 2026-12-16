'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import { regenerateInvite } from './service';

export async function regenerateInviteAction(groupId: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string') throw new Error('Invalid input');
    await regenerateInvite(db, { actorUserId: user.id, groupId });
    revalidatePath(`/groups/${groupId}`);
    revalidatePath(`/groups/${groupId}/settings`);
    return null;
  });
}
