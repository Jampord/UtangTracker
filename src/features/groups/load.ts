import { notFound } from 'next/navigation';
import { db } from '@/db/client';
import { DomainError } from '@/lib/errors';
import { getGroupView, type GroupView } from './service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadGroupOrNotFound(actorUserId: string, groupId: string): Promise<GroupView> {
  if (!UUID.test(groupId)) notFound();
  let view: GroupView | null = null;
  try {
    view = await getGroupView(db, { actorUserId, groupId });
  } catch (e) {
    if (!(e instanceof DomainError && e.code === 'NOT_FOUND')) throw e;
  }
  if (!view) notFound();
  return view;
}
