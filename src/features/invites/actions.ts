'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import { claimPlaceholder, joinAsNewMember, regenerateInvite } from './service';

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

export async function claimPlaceholderAction(
  token: string,
  memberId: string,
): Promise<ActionResult<{ groupId: string }>> {
  const user = await requireUser({ next: `/join/${encodeURIComponent(String(token))}` });
  return runAction(async () => {
    if (typeof token !== 'string' || typeof memberId !== 'string') throw new Error('Invalid input');
    const { groupId } = await claimPlaceholder(db, { token, userId: user.id, memberId });
    revalidatePath(`/groups/${groupId}`);
    return { groupId };
  });
}

export async function joinAsNewMemberAction(
  token: string,
  displayName: string,
): Promise<ActionResult<{ groupId: string }>> {
  const user = await requireUser({ next: `/join/${encodeURIComponent(String(token))}` });
  return runAction(async () => {
    if (typeof token !== 'string' || typeof displayName !== 'string') throw new Error('Invalid input');
    const { groupId } = await joinAsNewMember(db, { token, userId: user.id, displayName });
    revalidatePath(`/groups/${groupId}`);
    return { groupId };
  });
}
