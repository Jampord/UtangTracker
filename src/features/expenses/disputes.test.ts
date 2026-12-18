import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { activityEvents, expenseSplits, groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { payableBetween } from '@/features/balances/service';
import { createGroup, getGroupView } from '@/features/groups/service';
import { addPlaceholder, leaveGroup } from '@/features/members/service';
import { confirmPayment, createPayment } from '@/features/payments/service';
import { disputeShare, withdrawDispute } from './disputes';
import { createExpense, getExpenseDetail } from './service';

describe('disputes', () => {
  let db: Db;
  let ana: { id: string };
  let ben: { id: string };
  let cy: { id: string };
  let groupId: string;
  let anaM: string;
  let benM: string;
  let cyM: string;
  let expenseId: string;

  async function joinAsUser(name: string) {
    const user = await createTestUser(db, { name });
    const [m] = await db
      .insert(groupMembers)
      .values({ groupId, userId: user.id, displayName: name, claimedAt: new Date() })
      .returning();
    return { user, memberId: m.id };
  }

  const data = (over: Record<string, unknown> = {}) => ({
    description: 'Samgyup',
    amount: '300',
    payerMemberId: anaM,
    mode: 'equal',
    participantIds: [anaM, benM, cyM],
    exactAmounts: {},
    debtorMemberId: null,
    occurredOn: '2026-12-16',
    dueOn: null,
    ...over,
  });
  const make = async (userId: string, over: Record<string, unknown> = {}) => {
    const id = crypto.randomUUID();
    await createExpense(db, { actorUserId: userId, groupId, expenseId: id, data: data(over), confirmDuplicate: true });
    return id;
  };
  const dispute = (userId: string, reason = 'Not mine', id = expenseId) =>
    disputeShare(db, { actorUserId: userId, groupId, expenseId: id, reason });
  const withdraw = (userId: string) => withdrawDispute(db, { actorUserId: userId, groupId, expenseId });
  const payment = (from: string, to: string, amount: string) => ({
    id: crypto.randomUUID(),
    fromMemberId: from,
    toMemberId: to,
    amount,
    referenceNo: '',
    note: '',
  });
  const eventsOf = (type: string) =>
    db.select().from(activityEvents).where(and(eq(activityEvents.groupId, groupId), eq(activityEvents.type, type)));
  const benOwesAna = () => payableBetween(db, groupId, benM, anaM, 'PHP');

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada' }));
    anaM = (await getGroupView(db, { actorUserId: ana.id, groupId })).viewer.memberId;
    const b = await joinAsUser('Ben');
    const c = await joinAsUser('Cy');
    ben = b.user;
    cy = c.user;
    benM = b.memberId;
    cyM = c.memberId;
    expenseId = await make(ana.id);
  });

  it('a member disputes their own share', async () => {
    expect(await benOwesAna()).toBe(10000);
    await dispute(ben.id, '  I   skipped dessert ');
    const detail = await getExpenseDetail(db, { actorUserId: ben.id, groupId, expenseId });
    const split = detail.splits.find((s) => s.memberId === benM)!;
    expect(split.disputed).toBe(true);
    expect(split.disputeReason).toBe('I skipped dessert');
    expect(detail.viewerHasDispute).toBe(true);
    expect(detail.viewerCanDispute).toBe(false);
    const [row] = await db.select().from(expenseSplits).where(eq(expenseSplits.memberId, benM));
    expect(row.disputedAt).not.toBeNull();
    expect(await benOwesAna()).toBe(0);
    expect(await eventsOf('share_disputed')).toHaveLength(1);
  });

  it('dispute rules', async () => {
    await expect(dispute(ben.id, '   ')).rejects.toMatchObject({ message: "Say what's wrong with your share." });
    await expect(dispute(ben.id, 'x'.repeat(141))).rejects.toMatchObject({ message: 'Use 140 characters or fewer.' });
    await expect(dispute(ana.id)).rejects.toMatchObject({ message: 'You added this expense, so edit it instead.' });
    const dee = await joinAsUser('Dee');
    await expect(dispute(dee.user.id)).rejects.toMatchObject({ message: "You don't have a share in this expense." });
    expect((await getExpenseDetail(db, { actorUserId: dee.user.id, groupId, expenseId })).viewerCanDispute).toBe(false);
    await dispute(ben.id);
    await expect(dispute(ben.id)).rejects.toMatchObject({ message: 'You already disputed this share.' });
  });

  it('the payer is told they paid, not that they added it', async () => {
    const id = await make(ana.id, { payerMemberId: cyM });
    await expect(dispute(cy.id, 'Not mine', id)).rejects.toMatchObject({
      message: "You paid for this expense, so you can't dispute a share of it.",
    });
    await expect(dispute(ana.id, 'Not mine', id)).rejects.toMatchObject({
      message: 'You added this expense, so edit it instead.',
    });
  });

  it("refuses a dispute nobody could fix once the creator left and the payer can't edit", async () => {
    const { memberId: patM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Pat' });
    const dee = await joinAsUser('Dee');
    const id = await make(dee.user.id, { payerMemberId: patM, participantIds: [cyM, patM] });
    expect((await getExpenseDetail(db, { actorUserId: cy.id, groupId, expenseId: id })).fixerName).toBe('Dee');
    await leaveGroup(db, { actorUserId: dee.user.id, groupId });
    const detail = await getExpenseDetail(db, { actorUserId: cy.id, groupId, expenseId: id });
    expect(detail.fixerName).toBeNull();
    expect(detail.viewerCanDispute).toBe(false);
    await expect(dispute(cy.id, 'Not mine', id)).rejects.toMatchObject({
      message: "Nobody can fix this expense right now, so this share can't be disputed.",
    });
  });

  it('a signed-in payer can fix it once the creator left, so disputes stay open', async () => {
    const dee = await joinAsUser('Dee');
    const id = await make(dee.user.id, { payerMemberId: anaM, participantIds: [anaM, cyM] });
    await leaveGroup(db, { actorUserId: dee.user.id, groupId });
    const detail = await getExpenseDetail(db, { actorUserId: cy.id, groupId, expenseId: id });
    expect(detail.fixerName).toBe('Ana');
    expect(detail.viewerCanDispute).toBe(true);
    await dispute(cy.id, 'Not mine', id);
  });

  it('disputing a deleted or unknown expense is not found', async () => {
    await expect(dispute(ben.id, 'Not mine', crypto.randomUUID())).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it("rejects when the payer has left", async () => {
    const iou = await make(cy.id, {
      description: 'Ben owes me',
      amount: '50',
      payerMemberId: cyM,
      mode: 'iou',
      participantIds: [],
      debtorMemberId: benM,
    });
    const { id } = await createPayment(db, {
      actorUserId: ben.id,
      groupId,
      data: payment(benM, cyM, '50'),
      proofPublicId: null,
    });
    await confirmPayment(db, { actorUserId: cy.id, groupId, paymentId: id });
    await createPayment(db, { actorUserId: ana.id, groupId, data: payment(cyM, anaM, '100'), proofPublicId: null });
    await leaveGroup(db, { actorUserId: cy.id, groupId });
    const detail = await getExpenseDetail(db, { actorUserId: ben.id, groupId, expenseId: iou });
    expect(detail.viewerCanDispute).toBe(false);
    await expect(dispute(ben.id, 'Not mine', iou)).rejects.toMatchObject({
      message: "Cy has left the group, so this share can't be disputed.",
    });
  });

  it('withdraw counts the share again', async () => {
    await expect(withdraw(ben.id)).rejects.toMatchObject({ message: "There's no dispute to withdraw." });
    await dispute(ben.id);
    await withdraw(ben.id);
    const [row] = await db.select().from(expenseSplits).where(eq(expenseSplits.memberId, benM));
    expect(row.disputedAt).toBeNull();
    expect(row.disputeReason).toBeNull();
    expect(await benOwesAna()).toBe(10000);
    expect(await eventsOf('dispute_withdrawn')).toHaveLength(1);
  });
});
