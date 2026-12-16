import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, createTestUser } from "../../../tests/helpers/test-db";
import { expenseSplits, groupMembers } from "@/db/schema";
import type { Db } from "@/db/types";
import type { ExpenseInput } from "@/features/expenses/input";
import { createExpense, deleteExpense } from "@/features/expenses/service";
import { createGroup, getGroupView } from "@/features/groups/service";
import { addPlaceholder } from "@/features/members/service";
import { getGroupBalances, getHomeSummary, isMemberSettled } from "./service";

type User = { id: string; name: string };

describe("balance service", () => {
  let db: Db;
  let ana: User;
  let groupId: string;
  let anaM: string;
  let benM: string;
  let cyM: string;

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: "Ana" });
    ({ groupId } = await createGroup(db, {
      actorUserId: ana.id,
      actorName: "Ana",
      name: "Barkada",
    }));
    anaM = await memberOf(ana, groupId);
    ({ memberId: benM } = await addPlaceholder(db, {
      actorUserId: ana.id,
      groupId,
      displayName: "Ben",
    }));
    ({ memberId: cyM } = await addPlaceholder(db, {
      actorUserId: ana.id,
      groupId,
      displayName: "Cy",
    }));
  });

  async function memberOf(user: User, gid: string) {
    return (await getGroupView(db, { actorUserId: user.id, groupId: gid }))
      .viewer.memberId;
  }

  function input(amount: string, over: Partial<ExpenseInput>): ExpenseInput {
    return {
      description: "Samgyup",
      amount,
      payerMemberId: anaM,
      mode: "equal",
      participantIds: [],
      exactAmounts: {},
      debtorMemberId: null,
      occurredOn: "2026-12-16",
      dueOn: null,
      ...over,
    };
  }

  async function add(data: ExpenseInput, gid = groupId, user: User = ana) {
    const r = await createExpense(db, {
      actorUserId: user.id,
      groupId: gid,
      expenseId: crypto.randomUUID(),
      data,
      confirmDuplicate: true,
    });
    return (r as { expenseId: string }).expenseId;
  }

  async function joinAsUser(user: User, gid: string) {
    const [m] = await db
      .insert(groupMembers)
      .values({
        groupId: gid,
        userId: user.id,
        displayName: user.name,
        claimedAt: new Date(),
      })
      .returning();
    return m.id;
  }

  it("group balances from the viewer's side", async () => {
    await add(input("300", { participantIds: [anaM, benM, cyM] }));
    const b = await getGroupBalances(db, { actorUserId: ana.id, groupId });
    expect(b.viewer.owes).toEqual([]);
    expect(b.viewer.owed).toEqual(
      [
        { memberId: benM, name: "Ben", amountCentavos: 10000, currency: "PHP" },
        { memberId: cyM, name: "Cy", amountCentavos: 10000, currency: "PHP" },
      ].sort((x, y) => x.memberId.localeCompare(y.memberId)),
    );
    expect(b.everyone).toHaveLength(2);
    expect(
      b.everyone.every(
        (l) => l.creditor.id === anaM && l.creditor.name === "Ana",
      ),
    ).toBe(true);
  });

  it("IOUs in both directions net per pair", async () => {
    await add(input("100", { mode: "iou", debtorMemberId: benM }));
    await add(
      input("40", { mode: "iou", payerMemberId: benM, debtorMemberId: anaM }),
    );
    const b = await getGroupBalances(db, { actorUserId: ana.id, groupId });
    expect(b.everyone).toEqual([
      {
        debtor: { id: benM, name: "Ben" },
        creditor: { id: anaM, name: "Ana" },
        amountCentavos: 6000,
        currency: "PHP",
      },
    ]);
    expect(b.viewer.owed).toEqual([
      { memberId: benM, name: "Ben", amountCentavos: 6000, currency: "PHP" },
    ]);
  });

  it("deleted expenses don't count", async () => {
    const id = await add(input("300", { participantIds: [anaM, benM, cyM] }));
    await deleteExpense(db, { actorUserId: ana.id, groupId, expenseId: id });
    const b = await getGroupBalances(db, { actorUserId: ana.id, groupId });
    expect(b).toEqual({ viewer: { owes: [], owed: [] }, everyone: [] });
  });

  it("disputed shares don't count", async () => {
    const id = await add(input("300", { participantIds: [anaM, benM, cyM] }));
    await db
      .update(expenseSplits)
      .set({ disputedAt: new Date() })
      .where(
        and(eq(expenseSplits.expenseId, id), eq(expenseSplits.memberId, benM)),
      );
    const b = await getGroupBalances(db, { actorUserId: ana.id, groupId });
    expect(b.everyone.map((l) => l.debtor.name)).toEqual(["Cy"]);
  });

  it("isMemberSettled", async () => {
    expect(await isMemberSettled(db, groupId, benM)).toBe(true);
    const id = await add(input("100", { mode: "iou", debtorMemberId: benM }));
    expect(await isMemberSettled(db, groupId, benM)).toBe(false);
    expect(await isMemberSettled(db, groupId, anaM)).toBe(false);
    expect(await isMemberSettled(db, groupId, cyM)).toBe(true);
    await deleteExpense(db, { actorUserId: ana.id, groupId, expenseId: id });
    expect(await isMemberSettled(db, groupId, benM)).toBe(true);
  });

  it("non-members get NOT_FOUND", async () => {
    const stranger = await createTestUser(db, { name: "Zed" });
    await expect(
      getGroupBalances(db, { actorUserId: stranger.id, groupId }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("home summary keeps groups apart", async () => {
    const ben = await createTestUser(db, { name: "Ben Cruz" });
    const g1 = groupId;
    const ben1 = await joinAsUser(ben, g1);
    const { groupId: g2 } = await createGroup(db, {
      actorUserId: ana.id,
      actorName: "Ana",
      name: "Office",
    });
    const ana2 = await memberOf(ana, g2);
    const ben2 = await joinAsUser(ben, g2);
    await add(input("100", { mode: "iou", debtorMemberId: ben1 }), g1);
    await add(
      input("100", { mode: "iou", payerMemberId: ben2, debtorMemberId: ana2 }),
      g2,
    );

    const s = await getHomeSummary(db, ana.id);
    const php = (n: number) => [{ amountCentavos: n, currency: "PHP" }];
    expect(s.groups).toEqual([
      {
        id: g2,
        name: "Office",
        memberCount: 2,
        youOwe: php(10000),
        owedToYou: [],
      },
      {
        id: g1,
        name: "Barkada",
        memberCount: 4,
        youOwe: [],
        owedToYou: php(10000),
      },
    ]);
    expect(s.friends).toEqual([
      {
        userId: ben.id,
        name: "Ben Cruz",
        youOwe: php(10000),
        owesYou: php(10000),
      },
    ]);
  });

  it("home summary sums per group across pairs", async () => {
    await add(input("300", { participantIds: [anaM, benM, cyM] }));
    const s = await getHomeSummary(db, ana.id);
    expect(s.groups[0].owedToYou).toEqual([
      { amountCentavos: 20000, currency: "PHP" },
    ]);
  });

  it("home summary skips placeholders in friends", async () => {
    await add(input("300", { participantIds: [anaM, benM, cyM] }));
    const s = await getHomeSummary(db, ana.id);
    expect(s.friends).toEqual([]);
  });

  it("home summary omits friends with nothing owed and sorts by name", async () => {
    const zoe = await createTestUser(db, { name: "Zoe" });
    const bea = await createTestUser(db, { name: "Bea" });
    const kim = await createTestUser(db, { name: "Kim" });
    const zoeM = await joinAsUser(zoe, groupId);
    const beaM = await joinAsUser(bea, groupId);
    await joinAsUser(kim, groupId);
    await add(input("100", { mode: "iou", debtorMemberId: zoeM }));
    await add(input("100", { mode: "iou", debtorMemberId: beaM }));
    const s = await getHomeSummary(db, ana.id);
    expect(s.friends.map((f) => f.name)).toEqual(["Bea", "Zoe"]);
  });

  it("home summary with no groups", async () => {
    const solo = await createTestUser(db, { name: "Solo" });
    expect(await getHomeSummary(db, solo.id)).toEqual({
      groups: [],
      friends: [],
    });
  });
});
