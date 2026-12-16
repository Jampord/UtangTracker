import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { groupMembers } from "@/db/schema";
import { isUniqueViolationOn } from "@/db/errors";
import type { Db } from "@/db/types";
import { DomainError } from "@/lib/errors";
import { parseOrInvalid } from "@/lib/parse";
import { displayNameSchema } from "@/lib/validation";
import { recordEvent } from "@/features/activity/record";
import {
  findActiveMemberByName,
  requireAdmin,
  requireMembership,
} from "./membership";

function nameTakenError(existingName: string): DomainError {
  return new DomainError(
    "CONFLICT",
    `Someone in this group is already called "${existingName}".`,
  );
}

export async function addPlaceholder(
  db: Db,
  input: { actorUserId: string; groupId: string; displayName: string },
): Promise<{ memberId: string }> {
  const actor = await requireMembership(db, input.groupId, input.actorUserId);
  const displayName = parseOrInvalid(displayNameSchema, input.displayName);
  const clash = await findActiveMemberByName(db, input.groupId, displayName);
  if (clash) throw nameTakenError(clash.displayName);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(groupMembers)
        .values({ groupId: input.groupId, displayName })
        .returning({ id: groupMembers.id });
      await recordEvent(tx, {
        groupId: input.groupId,
        actorMemberId: actor.memberId,
        entityType: "member",
        entityId: row.id,
        type: "member_added",
        payload: { name: displayName },
      });
      return { memberId: row.id };
    });
  } catch (err) {
    if (isUniqueViolationOn(err, "group_members_name_uq")) {
      const winner = await findActiveMemberByName(
        db,
        input.groupId,
        displayName,
      );
      throw nameTakenError(winner?.displayName ?? displayName);
    }
    throw err;
  }
}

export async function unlinkMember(
  db: Db,
  input: { actorUserId: string; groupId: string; memberId: string },
): Promise<void> {
  const admin = await requireAdmin(db, input.groupId, input.actorUserId);
  await db.transaction(async (tx) => {
    const [unlinked] = await tx
      .update(groupMembers)
      .set({ userId: null, claimedAt: null })
      .where(
        and(
          eq(groupMembers.id, input.memberId),
          eq(groupMembers.groupId, input.groupId),
          eq(groupMembers.role, "member"),
          isNull(groupMembers.leftAt),
          isNotNull(groupMembers.userId),
        ),
      )
      .returning({
        id: groupMembers.id,
        displayName: groupMembers.displayName,
      });
    if (!unlinked) {
      throw new DomainError(
        "INVALID",
        "Only joined members who aren't admins can be unlinked.",
      );
    }
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: admin.memberId,
      entityType: "member",
      entityId: unlinked.id,
      type: "member_unlinked",
      payload: { name: unlinked.displayName },
    });
  });
}
