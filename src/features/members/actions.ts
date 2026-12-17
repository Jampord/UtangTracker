'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import { addPlaceholder, leaveGroup, removeMember, unlinkMember } from './service';

export async function addPlaceholderAction(
  groupId: string,
  displayName: string,
): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof displayName !== 'string') {
      throw new Error('Invalid input');
    }
    await addPlaceholder(db, { actorUserId: user.id, groupId, displayName });
    revalidatePath('/');
    revalidatePath(`/groups/${groupId}`);
    revalidatePath(`/groups/${groupId}/settings`);
    return null;
  });
}

export async function unlinkMemberAction(
  groupId: string,
  memberId: string,
): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof memberId !== 'string') {
      throw new Error('Invalid input');
    }
    await unlinkMember(db, { actorUserId: user.id, groupId, memberId });
    revalidatePath(`/groups/${groupId}`);
    revalidatePath(`/groups/${groupId}/settings`);
    return null;
  });
}

export async function leaveGroupAction(groupId: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string') throw new Error('Invalid input');
    await leaveGroup(db, { actorUserId: user.id, groupId });
    revalidatePath('/');
    revalidatePath(`/groups/${groupId}`);
    revalidatePath(`/groups/${groupId}/settings`);
    return null;
  });
}

export async function removeMemberAction(groupId: string, memberId: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof memberId !== 'string') throw new Error('Invalid input');
    await removeMember(db, { actorUserId: user.id, groupId, memberId });
    revalidatePath('/');
    revalidatePath(`/groups/${groupId}`);
    revalidatePath(`/groups/${groupId}/settings`);
    return null;
  });
}
