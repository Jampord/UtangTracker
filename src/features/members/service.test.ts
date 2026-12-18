import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { activityEvents, groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { disputeShare, withdrawDispute } from '@/features/expenses/disputes';
import { createExpense, deleteExpense } from '@/features/expenses/service';
import { createPayment } from '@/features/payments/service';
import { createGroup, getGroupView } from '@/features/groups/service';
import { joinAsNewMember } from '@/features/invites/service';
import * as membership from './membership';
import { addPlaceholder, leaveGroup, removeMember, unlinkMember } from './service';

describe('members service', () => {
  let db: Db;
  let ana: { id: string };
  let outsider: { id: string };
  let groupId: string;

  afterEach(() => vi.restoreAllMocks());

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    outsider = await createTestUser(db, { name: 'Out' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada 2016' }));
  });

  it('adds a placeholder', async () => {
    await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
    const view = await getGroupView(db, { actorUserId: ana.id, groupId });
    expect(view.members.find((m) => m.displayName === 'Ben')).toMatchObject({
      isPlaceholder: true,
      role: 'member',
      isYou: false,
    });
  });

  it('rejects a name that differs only by case and spacing', async () => {
    await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
    await expect(
      addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: ' ben ' }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: 'Someone in this group is already called "Ben".' });
  });

  it('rejects non-members', async () => {
    await expect(
      addPlaceholder(db, { actorUserId: outsider.id, groupId, displayName: 'X' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('maps a name race at the unique index to the existing-name conflict', async () => {
    await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
    const real = membership.findActiveMemberByName;
    const spy = vi
      .spyOn(membership, 'findActiveMemberByName')
      .mockImplementationOnce(async () => undefined)
      .mockImplementation(real);
    await expect(
      addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'ben' }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: 'Someone in this group is already called "Ben".' });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  describe('unlinkMember', () => {
    const msg = "Only joined members who aren't admins can be unlinked.";

    it('refuses admins and unclaimed placeholders', async () => {
      const view = await getGroupView(db, { actorUserId: ana.id, groupId });
      const { memberId: ph } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
      await expect(
        unlinkMember(db, { actorUserId: ana.id, groupId, memberId: view.viewer.memberId }),
      ).rejects.toMatchObject({ code: 'INVALID', message: msg });
      await expect(unlinkMember(db, { actorUserId: ana.id, groupId, memberId: ph })).rejects.toMatchObject({
        code: 'INVALID',
        message: msg,
      });
    });

    it('non-member gets NOT_FOUND', async () => {
      const { memberId: ph } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
      await expect(
        unlinkMember(db, { actorUserId: outsider.id, groupId, memberId: ph }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('only admins unlink', async () => {
      const { inviteToken } = await getGroupView(db, { actorUserId: ana.id, groupId });
      const cara = await createTestUser(db, { name: 'Cara' });
      const ben = await createTestUser(db, { name: 'Ben' });
      await joinAsNewMember(db, { token: inviteToken, userId: cara.id, displayName: 'Cara' });
      await joinAsNewMember(db, { token: inviteToken, userId: ben.id, displayName: 'Ben' });
      const view = await getGroupView(db, { actorUserId: ana.id, groupId });
      const benId = view.members.find((m) => m.displayName === 'Ben')!.id;
      await expect(
        unlinkMember(db, { actorUserId: cara.id, groupId, memberId: benId }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Only admins can do that.' });
    });

    it('keeps the name and turns the member back into a placeholder', async () => {
      const { inviteToken } = await getGroupView(db, { actorUserId: ana.id, groupId });
      const ben = await createTestUser(db, { name: 'Ben' });
      await joinAsNewMember(db, { token: inviteToken, userId: ben.id, displayName: 'Ben' });
      const before = await getGroupView(db, { actorUserId: ana.id, groupId });
      const benId = before.members.find((m) => m.displayName === 'Ben')!.id;
      await unlinkMember(db, { actorUserId: ana.id, groupId, memberId: benId });
      const after = await getGroupView(db, { actorUserId: ana.id, groupId });
      expect(after.members.find((m) => m.id === benId)).toMatchObject({
        displayName: 'Ben',
        isPlaceholder: true,
      });
    });

    it("never touches a member of another group", async () => {
      const bob = await createTestUser(db, { name: 'Bob' });
      const { groupId: other } = await createGroup(db, { actorUserId: bob.id, actorName: 'Bob', name: 'Other' });
      const { inviteToken } = await getGroupView(db, { actorUserId: bob.id, groupId: other });
      const dan = await createTestUser(db, { name: 'Dan' });
      await joinAsNewMember(db, { token: inviteToken, userId: dan.id, displayName: 'Dan' });
      const otherView = await getGroupView(db, { actorUserId: bob.id, groupId: other });
      const danId = otherView.members.find((m) => m.displayName === 'Dan')!.id;
      await expect(
        unlinkMember(db, { actorUserId: ana.id, groupId, memberId: danId }),
      ).rejects.toMatchObject({ code: 'INVALID', message: msg });
      const after = await getGroupView(db, { actorUserId: bob.id, groupId: other });
      expect(after.members.find((m) => m.id === danId)?.isPlaceholder).toBe(false);
    });
  });
});

describe('leaving and removing', () => {
  let db: Db;
  let ana: { id: string };
  let ben: { id: string };
  let groupId: string;
  let anaM: string;
  let benM: string;
  let cyM: string;

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    ben = await createTestUser(db, { name: 'Ben' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada' }));
    const view = await getGroupView(db, { actorUserId: ana.id, groupId });
    anaM = view.viewer.memberId;
    await joinAsNewMember(db, { token: view.inviteToken, userId: ben.id, displayName: 'Ben' });
    benM = (await getGroupView(db, { actorUserId: ben.id, groupId })).viewer.memberId;
    ({ memberId: cyM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Cy' }));
  });

  async function iou(payerMemberId: string, debtorMemberId: string) {
    const expenseId = crypto.randomUUID();
    await createExpense(db, {
      actorUserId: ana.id,
      groupId,
      expenseId,
      confirmDuplicate: true,
      data: {
        description: 'Taxi',
        amount: '100',
        payerMemberId,
        mode: 'iou',
        participantIds: [],
        exactAmounts: {},
        debtorMemberId,
        occurredOn: '2026-12-16',
        dueOn: null,
      },
    });
    return expenseId;
  }

  async function member(id: string) {
    const [row] = await db.select().from(groupMembers).where(eq(groupMembers.id, id));
    return row;
  }

  async function events(type: string) {
    return db
      .select()
      .from(activityEvents)
      .where(and(eq(activityEvents.groupId, groupId), eq(activityEvents.type, type)));
  }

  const SETTLE_FIRST = 'Settle up first. You can leave once your balance in this group is ₱0.';

  it("can't leave while owing", async () => {
    await iou(benM, anaM);
    await expect(leaveGroup(db, { actorUserId: ana.id, groupId })).rejects.toMatchObject({
      code: 'INVALID',
      message: SETTLE_FIRST,
    });
    expect((await member(anaM)).leftAt).toBeNull();
  });

  it("can't leave while owed", async () => {
    await iou(anaM, benM);
    await expect(leaveGroup(db, { actorUserId: ana.id, groupId })).rejects.toMatchObject({
      code: 'INVALID',
      message: SETTLE_FIRST,
    });
  });

  it('can leave when settled', async () => {
    await iou(anaM, cyM);
    await leaveGroup(db, { actorUserId: ben.id, groupId });
    expect((await member(benM)).leftAt).toBeInstanceOf(Date);
    const [event] = await events('member_left');
    expect(event).toMatchObject({ actorMemberId: benM, payload: { name: 'Ben' } });
    await expect(getGroupView(db, { actorUserId: ben.id, groupId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('last admin leaving promotes the earliest member', async () => {
    const dee = await createTestUser(db, { name: 'Dee' });
    const view = await getGroupView(db, { actorUserId: ana.id, groupId });
    await joinAsNewMember(db, { token: view.inviteToken, userId: dee.id, displayName: 'Dee' });
    await leaveGroup(db, { actorUserId: ana.id, groupId });
    expect((await member(benM)).role).toBe('admin');
    expect((await member(cyM)).role).toBe('member');
    const [event] = await events('member_left');
    expect(event.payload).toEqual({ name: 'Ana', newAdminName: 'Ben' });
  });

  it('non-members get NOT_FOUND when leaving', async () => {
    await expect(leaveGroup(db, { actorUserId: 'no-such-user', groupId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('removing a settled placeholder', async () => {
    await removeMember(db, { actorUserId: ana.id, groupId, memberId: cyM });
    expect((await member(cyM)).leftAt).toBeInstanceOf(Date);
    const [event] = await events('member_removed');
    expect(event).toMatchObject({ actorMemberId: anaM, entityId: cyM, payload: { name: 'Cy' } });
    await expect(addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Cy' })).resolves.toBeTruthy();
  });

  it("can't remove someone with a balance", async () => {
    await iou(anaM, cyM);
    await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: cyM })).rejects.toMatchObject({
      code: 'INVALID',
      message: "Cy still has a balance in this group. They can be removed once it's ₱0.",
    });
    expect((await member(cyM)).leftAt).toBeNull();
  });

  it("non-admin can't remove", async () => {
    await expect(removeMember(db, { actorUserId: ben.id, groupId, memberId: cyM })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it("can't remove yourself or an admin", async () => {
    await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: anaM })).rejects.toMatchObject({
      code: 'INVALID',
      message: 'Use Leave group to leave.',
    });
    await db.update(groupMembers).set({ role: 'admin' }).where(eq(groupMembers.id, benM));
    await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: benM })).rejects.toMatchObject({
      code: 'INVALID',
      message: "Admins can't be removed.",
    });
  });

  it('removing someone not in the group gives NOT_FOUND', async () => {
    await removeMember(db, { actorUserId: ana.id, groupId, memberId: cyM });
    await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: cyM })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: 'nope' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('rejoining after leaving creates a new membership', async () => {
    await leaveGroup(db, { actorUserId: ben.id, groupId });
    const token = (await getGroupView(db, { actorUserId: ana.id, groupId })).inviteToken;
    await joinAsNewMember(db, { token, userId: ben.id, displayName: 'Ben' });
    const rows = await db.select().from(groupMembers).where(eq(groupMembers.userId, ben.id));
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.leftAt === null)).toHaveLength(1);
    expect((await member(benM)).leftAt).toBeInstanceOf(Date);
  });

  describe('payment and dispute blockers', () => {
    const PENDING = 'You have a payment waiting to be confirmed or cancelled.';
    const DISPUTE =
      "There's an open dispute on an expense you're part of. It needs to be withdrawn or fixed first.";

    async function benPendingPayment() {
      const expenseId = await iou(anaM, benM);
      await createPayment(db, {
        actorUserId: ben.id,
        groupId,
        proofPublicId: null,
        data: { id: crypto.randomUUID(), fromMemberId: benM, toMemberId: anaM, amount: '100', referenceNo: '', note: '' },
      });
      return expenseId;
    }

    it("can't leave with a pending payment", async () => {
      const expenseId = await benPendingPayment();
      await expect(leaveGroup(db, { actorUserId: ben.id, groupId })).rejects.toMatchObject({ message: SETTLE_FIRST });
      await deleteExpense(db, { actorUserId: ana.id, groupId, expenseId });
      await expect(leaveGroup(db, { actorUserId: ben.id, groupId })).rejects.toMatchObject({
        code: 'INVALID',
        message: PENDING,
      });
      await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: benM })).rejects.toMatchObject({
        code: 'INVALID',
        message: 'Ben has a payment waiting to be confirmed or cancelled.',
      });
      expect((await member(benM)).leftAt).toBeNull();
    });

    async function sharedExpense() {
      const expenseId = crypto.randomUUID();
      await createExpense(db, {
        actorUserId: ana.id,
        groupId,
        expenseId,
        confirmDuplicate: true,
        data: {
          description: 'Dinner',
          amount: '100',
          payerMemberId: anaM,
          mode: 'equal',
          participantIds: [anaM, benM],
          exactAmounts: {},
          debtorMemberId: null,
          occurredOn: '2026-12-16',
          dueOn: null,
        },
      });
      await disputeShare(db, { actorUserId: ben.id, groupId, expenseId, reason: 'Not mine' });
      return expenseId;
    }

    it("can't leave with an open dispute on your share", async () => {
      const expenseId = await sharedExpense();
      await expect(leaveGroup(db, { actorUserId: ben.id, groupId })).rejects.toMatchObject({
        code: 'INVALID',
        message: DISPUTE,
      });
      await expect(removeMember(db, { actorUserId: ana.id, groupId, memberId: benM })).rejects.toMatchObject({
        code: 'INVALID',
        message: 'Ben has an open dispute on an expense. It needs to be withdrawn or fixed first.',
      });
      await withdrawDispute(db, { actorUserId: ben.id, groupId, expenseId });
      await deleteExpense(db, { actorUserId: ana.id, groupId, expenseId });
      await leaveGroup(db, { actorUserId: ben.id, groupId });
      expect((await member(benM)).leftAt).toBeInstanceOf(Date);
    });

    it("can't leave with an open dispute on an expense you paid", async () => {
      const expenseId = await sharedExpense();
      await expect(leaveGroup(db, { actorUserId: ana.id, groupId })).rejects.toMatchObject({
        code: 'INVALID',
        message: DISPUTE,
      });
      await withdrawDispute(db, { actorUserId: ben.id, groupId, expenseId });
      await deleteExpense(db, { actorUserId: ana.id, groupId, expenseId });
      await leaveGroup(db, { actorUserId: ana.id, groupId });
      expect((await member(anaM)).leftAt).toBeInstanceOf(Date);
    });
    it("can't leave with an open dispute on an expense you created for a placeholder payer", async () => {
      const expenseId = crypto.randomUUID();
      await createExpense(db, {
        actorUserId: ana.id,
        groupId,
        expenseId,
        confirmDuplicate: true,
        data: {
          description: 'Dinner',
          amount: '100',
          payerMemberId: cyM,
          mode: 'equal',
          participantIds: [cyM, benM],
          exactAmounts: {},
          debtorMemberId: null,
          occurredOn: '2026-12-16',
          dueOn: null,
        },
      });
      await disputeShare(db, { actorUserId: ben.id, groupId, expenseId, reason: 'Not mine' });
      await expect(leaveGroup(db, { actorUserId: ana.id, groupId })).rejects.toMatchObject({
        code: 'INVALID',
        message: DISPUTE,
      });
      await withdrawDispute(db, { actorUserId: ben.id, groupId, expenseId });
      await leaveGroup(db, { actorUserId: ana.id, groupId });
      expect((await member(anaM)).leftAt).toBeInstanceOf(Date);
    });
  });
});
