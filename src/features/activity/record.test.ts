import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { createTestDb, createTestUser } from "../../../tests/helpers/test-db";
import { activityEvents, groupMembers, groups } from "@/db/schema";
import { recordEvent } from "./record";

it("stores the event with its payload", async () => {
  const db = await createTestDb();
  const user = await createTestUser(db);
  const [group] = await db
    .insert(groups)
    .values({ name: "A", createdByUserId: user.id })
    .returning();
  const [member] = await db
    .insert(groupMembers)
    .values({
      groupId: group.id,
      userId: user.id,
      displayName: "Ana",
      role: "admin",
    })
    .returning();
  await recordEvent(db, {
    groupId: group.id,
    actorMemberId: member.id,
    entityType: "group",
    entityId: group.id,
    type: "group_renamed",
    payload: { before: "A", after: "B" },
  });
  const [row] = await db
    .select()
    .from(activityEvents)
    .where(eq(activityEvents.groupId, group.id));
  expect(row.type).toBe("group_renamed");
  expect(row.payload).toEqual({ before: "A", after: "B" });
  expect(row.entityType).toBe("group");
});
