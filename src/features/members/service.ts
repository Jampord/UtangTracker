import { groupMembers } from '@/db/schema';
import { isUniqueViolationOn } from '@/db/errors';
import type { Db } from '@/db/types';
import { DomainError } from '@/lib/errors';
import { parseOrInvalid } from '@/lib/parse';
import { displayNameSchema } from '@/lib/validation';
import { findActiveMemberByName, requireMembership } from './membership';

function nameTakenError(existingName: string): DomainError {
  return new DomainError('CONFLICT', `Someone in this group is already called "${existingName}".`);
}

export async function addPlaceholder(
  db: Db,
  input: { actorUserId: string; groupId: string; displayName: string },
): Promise<{ memberId: string }> {
  await requireMembership(db, input.groupId, input.actorUserId);
  const displayName = parseOrInvalid(displayNameSchema, input.displayName);
  const clash = await findActiveMemberByName(db, input.groupId, displayName);
  if (clash) throw nameTakenError(clash.displayName);
  try {
    const [row] = await db
      .insert(groupMembers)
      .values({ groupId: input.groupId, displayName })
      .returning({ id: groupMembers.id });
    return { memberId: row.id };
  } catch (err) {
    if (isUniqueViolationOn(err, 'group_members_name_uq')) {
      const winner = await findActiveMemberByName(db, input.groupId, displayName);
      throw nameTakenError(winner?.displayName ?? displayName);
    }
    throw err;
  }
}
