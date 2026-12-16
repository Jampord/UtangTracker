import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { groupInvites, groupMembers, groups } from "@/db/schema";
import type { Db } from "@/db/types";
import { parseOrInvalid } from "@/lib/parse";
import { displayNameSchema, groupNameSchema } from "@/lib/validation";
import { requireAdmin, requireMembership } from "@/features/members/membership";
import { newInviteToken } from "@/features/invites/service";
import { recordEvent } from "@/features/activity/record";

export type GroupView = {
  id: string;
  name: string;
  viewer: { memberId: string; role: "admin" | "member" };
  members: Array<{
    id: string;
    displayName: string;
    role: "admin" | "member";
    isPlaceholder: boolean;
    isYou: boolean;
  }>;
  inviteToken: string;
};

export async function createGroup(
  db: Db,
  input: { actorUserId: string; actorName: string; name: string },
): Promise<{ groupId: string }> {
  const name = parseOrInvalid(groupNameSchema, input.name);
  const displayName = parseOrInvalid(displayNameSchema, input.actorName);
  return db.transaction(async (tx) => {
    const [group] = await tx
      .insert(groups)
      .values({ name, createdByUserId: input.actorUserId })
      .returning({ id: groups.id });
    const [member] = await tx
      .insert(groupMembers)
      .values({
        groupId: group.id,
        userId: input.actorUserId,
        displayName,
        role: "admin",
        claimedAt: new Date(),
      })
      .returning({ id: groupMembers.id });
    await tx.insert(groupInvites).values({
      groupId: group.id,
      token: newInviteToken(),
      createdByMemberId: member.id,
    });
    await recordEvent(tx, {
      groupId: group.id,
      actorMemberId: member.id,
      entityType: "group",
      entityId: group.id,
      type: "group_created",
      payload: { name },
    });
    return { groupId: group.id };
  });
}

export async function listGroupsForUser(
  db: Db,
  userId: string,
): Promise<Array<{ id: string; name: string; memberCount: number }>> {
  const mine = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .innerJoin(groupMembers, eq(groupMembers.groupId, groups.id))
    .where(and(eq(groupMembers.userId, userId), isNull(groupMembers.leftAt)))
    .orderBy(desc(groups.createdAt));
  if (mine.length === 0) return [];
  const counts = await db
    .select({
      groupId: groupMembers.groupId,
      count: sql<number>`count(*)::int`,
    })
    .from(groupMembers)
    .where(
      and(
        inArray(
          groupMembers.groupId,
          mine.map((g) => g.id),
        ),
        isNull(groupMembers.leftAt),
      ),
    )
    .groupBy(groupMembers.groupId);
  const byGroup = new Map(counts.map((c) => [c.groupId, c.count]));
  return mine.map((g) => ({ ...g, memberCount: byGroup.get(g.id) ?? 0 }));
}

export async function getGroupView(
  db: Db,
  input: { actorUserId: string; groupId: string },
): Promise<GroupView> {
  const viewer = await requireMembership(db, input.groupId, input.actorUserId);
  const [group] = await db
    .select({ id: groups.id, name: groups.name })
    .from(groups)
    .where(eq(groups.id, input.groupId));
  const members = await db
    .select()
    .from(groupMembers)
    .where(
      and(eq(groupMembers.groupId, input.groupId), isNull(groupMembers.leftAt)),
    )
    .orderBy(asc(groupMembers.joinedAt), asc(groupMembers.displayName));
  const [invite] = await db
    .select({ token: groupInvites.token })
    .from(groupInvites)
    .where(
      and(
        eq(groupInvites.groupId, input.groupId),
        isNull(groupInvites.revokedAt),
      ),
    );
  return {
    id: group.id,
    name: group.name,
    viewer,
    members: members.map((m) => ({
      id: m.id,
      displayName: m.displayName,
      role: m.role,
      isPlaceholder: m.userId === null,
      isYou: m.id === viewer.memberId,
    })),
    inviteToken: invite.token,
  };
}

export async function renameGroup(
  db: Db,
  input: { actorUserId: string; groupId: string; name: string },
): Promise<void> {
  const admin = await requireAdmin(db, input.groupId, input.actorUserId);
  const name = parseOrInvalid(groupNameSchema, input.name);
  await db.transaction(async (tx) => {
    const [before] = await tx
      .select({ name: groups.name })
      .from(groups)
      .where(eq(groups.id, input.groupId));
    if (before.name === name) return;
    await tx.update(groups).set({ name }).where(eq(groups.id, input.groupId));
    await recordEvent(tx, {
      groupId: input.groupId,
      actorMemberId: admin.memberId,
      entityType: "group",
      entityId: input.groupId,
      type: "group_renamed",
      payload: { before: before.name, after: name },
    });
  });
}
