import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, createTestUser } from "../../../tests/helpers/test-db";
import { activityEvents } from "@/db/schema";
import type { Db } from "@/db/types";
import {
  createGroup,
  getGroupView,
  renameGroup,
} from "@/features/groups/service";
import {
  claimPlaceholder,
  joinAsNewMember,
  regenerateInvite,
} from "@/features/invites/service";
import { addPlaceholder, unlinkMember } from "@/features/members/service";
import { listActivity } from "./service";

describe("activity service", () => {
  let db: Db;
  let ana: { id: string };
  let groupId: string;

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: "Ana" });
    ({ groupId } = await createGroup(db, {
      actorUserId: ana.id,
      actorName: "Ana",
      name: "Barkada",
    }));
  });

  async function types() {
    const rows = await db
      .select({ type: activityEvents.type })
      .from(activityEvents)
      .where(eq(activityEvents.groupId, groupId))
      .orderBy(asc(activityEvents.createdAt), asc(activityEvents.id));
    return rows.map((r) => r.type);
  }

  async function token() {
    return (await getGroupView(db, { actorUserId: ana.id, groupId }))
      .inviteToken;
  }

  it("creating a group, adding a placeholder, joining and renaming each record one event", async () => {
    expect(await types()).toEqual(["group_created"]);
    const { memberId: benM } = await addPlaceholder(db, {
      actorUserId: ana.id,
      groupId,
      displayName: "Ben",
    });
    expect(await types()).toEqual(["group_created", "member_added"]);

    const ben = await createTestUser(db, { name: "Ben" });
    await claimPlaceholder(db, {
      token: await token(),
      userId: ben.id,
      memberId: benM,
    });
    expect((await types()).at(-1)).toBe("member_claimed");

    const cy = await createTestUser(db, { name: "Cy" });
    await joinAsNewMember(db, {
      token: await token(),
      userId: cy.id,
      displayName: "Cy",
    });
    expect((await types()).at(-1)).toBe("member_joined");

    await renameGroup(db, { actorUserId: ana.id, groupId, name: "Tropa" });
    await regenerateInvite(db, { actorUserId: ana.id, groupId });
    await unlinkMember(db, { actorUserId: ana.id, groupId, memberId: benM });
    expect(await types()).toEqual([
      "group_created",
      "member_added",
      "member_claimed",
      "member_joined",
      "group_renamed",
      "invite_regenerated",
      "member_unlinked",
    ]);
  });

  it("records names in the payloads", async () => {
    await addPlaceholder(db, {
      actorUserId: ana.id,
      groupId,
      displayName: "Ben",
    });
    await renameGroup(db, { actorUserId: ana.id, groupId, name: "Tropa" });
    const feed = await listActivity(db, { actorUserId: ana.id, groupId });
    expect(feed.map((f) => [f.type, f.actorName, f.payload])).toEqual([
      ["group_renamed", "Ana", { before: "Barkada", after: "Tropa" }],
      ["member_added", "Ana", { name: "Ben" }],
      ["group_created", "Ana", { name: "Barkada" }],
    ]);
  });

  it("failed writes record nothing", async () => {
    await addPlaceholder(db, {
      actorUserId: ana.id,
      groupId,
      displayName: "Ben",
    });
    await expect(
      addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: "ben" }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await types()).toEqual(["group_created", "member_added"]);
  });

  it("feed is newest first and readable by members only", async () => {
    await addPlaceholder(db, {
      actorUserId: ana.id,
      groupId,
      displayName: "Ben",
    });
    const feed = await listActivity(db, { actorUserId: ana.id, groupId });
    expect(feed.map((f) => f.type)).toEqual(["member_added", "group_created"]);
    expect(feed[0].createdAt).toBeInstanceOf(Date);
    expect(
      await listActivity(db, { actorUserId: ana.id, groupId, limit: 1 }),
    ).toHaveLength(1);

    const stranger = await createTestUser(db, { name: "Zed" });
    await expect(
      listActivity(db, { actorUserId: stranger.id, groupId }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
