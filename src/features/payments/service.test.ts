import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { activityEvents, groupMembers, payments } from '@/db/schema';
import type { Db } from '@/db/types';
import { createExpense } from '@/features/expenses/service';
import { createGroup, getGroupView } from '@/features/groups/service';
import { addPlaceholder, leaveGroup } from '@/features/members/service';
import { payableBetween } from '@/features/balances/service';
import type { PaymentInput } from './input';
import {
  cancelPayment,
  checkPaymentCreate,
  confirmPayment,
  createPayment,
  getPaymentDetail,
  getProofLocation,
  listPayments,
  rejectPayment,
  undoPayment,
} from './service';

describe('payment service', () => {
  let db: Db;
  let ana: { id: string };
  let ben: { id: string };
  let groupId: string;
  let anaM: string;
  let benM: string;
  let cyM: string;

  async function joinAsUser(name: string) {
    const user = await createTestUser(db, { name });
    const [m] = await db
      .insert(groupMembers)
      .values({ groupId, userId: user.id, displayName: name, claimedAt: new Date() })
      .returning();
    return { user, memberId: m.id };
  }

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada' }));
    anaM = (await getGroupView(db, { actorUserId: ana.id, groupId })).viewer.memberId;
    const b = await joinAsUser('Ben');
    ben = b.user;
    benM = b.memberId;
    ({ memberId: cyM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Cy' }));
    await createExpense(db, {
      actorUserId: ana.id,
      groupId,
      expenseId: crypto.randomUUID(),
      confirmDuplicate: false,
      data: {
        description: 'Samgyup',
        amount: '300',
        payerMemberId: anaM,
        mode: 'equal',
        participantIds: [anaM, benM, cyM],
        exactAmounts: {},
        debtorMemberId: null,
        occurredOn: '2026-12-16',
        dueOn: null,
      },
    });
  });

  function form(over: Partial<PaymentInput> & Pick<PaymentInput, 'fromMemberId' | 'toMemberId'>): PaymentInput {
    return { id: crypto.randomUUID(), amount: '40', referenceNo: '', note: '', ...over };
  }

  const pay = (userId: string, over: Parameters<typeof form>[0], proof: string | null = null) =>
    createPayment(db, { actorUserId: userId, groupId, data: form(over), proofPublicId: proof });
  const benPays = (amount = '40') => pay(ben.id, { fromMemberId: benM, toMemberId: anaM, amount });
  const act = (userId: string, paymentId: string) => ({ actorUserId: userId, groupId, paymentId });
  const owed = (from: string, to: string) => payableBetween(db, groupId, from, to, 'PHP');
  async function eventsOf(type: string) {
    return db.select().from(activityEvents).where(and(eq(activityEvents.groupId, groupId), eq(activityEvents.type, type)));
  }
  async function cyPaysAnaIou() {
    // Cy paid P200 for Ana, so Ana owes Cy P100 after Cy's P100 share of the first expense.
    await createExpense(db, {
      actorUserId: ana.id,
      groupId,
      expenseId: crypto.randomUUID(),
      confirmDuplicate: true,
      data: {
        description: 'Ride',
        amount: '200',
        payerMemberId: cyM,
        mode: 'iou',
        participantIds: [],
        exactAmounts: {},
        debtorMemberId: anaM,
        occurredOn: '2026-12-16',
        dueOn: null,
      },
    });
  }

  it('payer-logged payments wait', async () => {
    const r = await benPays();
    expect(r.status).toBe('pending');
    expect(await owed(benM, anaM)).toBe(10000 - 4000);
    const [row] = await db.select().from(payments).where(eq(payments.id, r.id));
    expect(row.resolvedAt).toBeNull();
  });

  it('recipient-logged payments count', async () => {
    const r = await pay(ana.id, { fromMemberId: benM, toMemberId: anaM });
    expect(r.status).toBe('confirmed');
    expect(await owed(benM, anaM)).toBe(6000);
  });

  it('payments to a placeholder count', async () => {
    await cyPaysAnaIou();
    const r = await pay(ana.id, { fromMemberId: anaM, toMemberId: cyM, amount: '100' });
    expect(r.status).toBe('confirmed');
  });

  it('only the payer or recipient records', async () => {
    const dee = await joinAsUser('Dee');
    await expect(pay(dee.user.id, { fromMemberId: benM, toMemberId: anaM })).rejects.toThrow(
      'You can only record a payment you made or received.',
    );
  });

  it('caps at what is owed minus pending', async () => {
    await benPays('40');
    await expect(benPays('70')).rejects.toThrow("More than what's owed. The most you can record is ₱60.00.");
    await expect(benPays('60')).resolves.toMatchObject({ status: 'pending' });
    await expect(benPays('1')).rejects.toThrow("There's nothing owed between you two right now.");
    await expect(pay(ben.id, { fromMemberId: benM, toMemberId: cyM })).rejects.toThrow(
      "There's nothing owed between you two right now.",
    );
  });

  it('confirming is never blocked by the cap', async () => {
    const r = await benPays('100');
    await expect(confirmPayment(db, act(ana.id, r.id))).resolves.toBeUndefined();
  });

  it('double submit returns the first', async () => {
    const data = form({ fromMemberId: benM, toMemberId: anaM });
    const a = await createPayment(db, { actorUserId: ben.id, groupId, data, proofPublicId: null });
    const b = await createPayment(db, { actorUserId: ben.id, groupId, data, proofPublicId: null });
    expect(b).toEqual(a);
    expect(await db.select().from(payments).where(eq(payments.id, data.id))).toHaveLength(1);
    expect(await eventsOf('payment_recorded')).toHaveLength(1);
  });

  it('a concurrent double tap returns the first payment, not a cap error', async () => {
    const data = form({ fromMemberId: benM, toMemberId: anaM, amount: '70' });
    const tap = () => createPayment(db, { actorUserId: ben.id, groupId, data, proofPublicId: null });
    const [a, b] = await Promise.all([tap(), tap()]);
    expect(b).toEqual(a);
    expect(await db.select().from(payments).where(eq(payments.id, data.id))).toHaveLength(1);
  });

  it('refuses a reused id from someone else', async () => {
    const data = form({ fromMemberId: benM, toMemberId: anaM });
    await createPayment(db, { actorUserId: ben.id, groupId, data, proofPublicId: null });
    await expect(
      createPayment(db, { actorUserId: ana.id, groupId, data: { ...data, fromMemberId: benM }, proofPublicId: null }),
    ).rejects.toThrow('Something went wrong. Try again.');
  });

  it('malformed ids are refused instead of reaching the database', async () => {
    await expect(pay(ben.id, { fromMemberId: benM, toMemberId: 'not-a-uuid' })).rejects.toMatchObject({
      code: 'INVALID',
      message: "That person isn't in this group anymore.",
    });
    await expect(
      getProofLocation(db, { actorUserId: ben.id, groupId: 'not-a-uuid', paymentId: crypto.randomUUID() }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Group not found.' });
  });

  it("people who left can't be paid", async () => {
    const dee = await joinAsUser('Dee');
    await leaveGroup(db, { actorUserId: dee.user.id, groupId });
    await expect(pay(ben.id, { fromMemberId: benM, toMemberId: dee.memberId })).rejects.toThrow(
      "That person isn't in this group anymore.",
    );
  });

  it('stores the trimmed reference, note and proof', async () => {
    const r = await pay(ben.id, { fromMemberId: benM, toMemberId: anaM, referenceNo: ' 123 ', note: ' sent  via gcash ' }, 'proof/abc');
    const d = await getPaymentDetail(db, act(ana.id, r.id));
    expect(d).toMatchObject({ referenceNo: '123', note: 'sent via gcash', hasProof: true, recordedBy: 'Ben', recordedByMemberId: benM });
    expect(await getProofLocation(db, act(ana.id, r.id))).toBe('proof/abc');
  });

  it('confirm, reject and cancel act once', async () => {
    const a = await benPays();
    await confirmPayment(db, act(ana.id, a.id));
    const [row] = await db.select().from(payments).where(eq(payments.id, a.id));
    expect(row.status).toBe('confirmed');
    expect(row.resolvedAt).not.toBeNull();
    await expect(confirmPayment(db, act(ana.id, a.id))).rejects.toThrow('This payment was already confirmed.');
    await expect(cancelPayment(db, act(ben.id, a.id))).rejects.toThrow('This payment was already confirmed.');

    const before = await owed(benM, anaM);
    const b = await benPays('10');
    await rejectPayment(db, act(ana.id, b.id));
    expect(await owed(benM, anaM)).toBe(before);
    await expect(cancelPayment(db, act(ben.id, b.id))).rejects.toThrow('This payment was already marked not received.');
    await expect(rejectPayment(db, act(ana.id, b.id))).rejects.toThrow('This payment was already marked not received.');

    const c = await benPays('10');
    await cancelPayment(db, act(ben.id, c.id));
    await expect(confirmPayment(db, act(ana.id, c.id))).rejects.toThrow('This payment was already cancelled.');
  });

  it('only the recipient confirms or rejects; only the recorder cancels', async () => {
    const a = await benPays();
    await expect(confirmPayment(db, act(ben.id, a.id))).rejects.toThrow('Only the person who received this payment can do that.');
    await expect(rejectPayment(db, act(ben.id, a.id))).rejects.toThrow('Only the person who received this payment can do that.');
    await expect(cancelPayment(db, act(ana.id, a.id))).rejects.toThrow('Only the person who recorded this payment can cancel it.');
  });

  it('undo restores the debt', async () => {
    const a = await pay(ana.id, { fromMemberId: benM, toMemberId: anaM });
    expect(await owed(benM, anaM)).toBe(6000);
    const { reversalId } = await undoPayment(db, act(ana.id, a.id));
    expect(await owed(benM, anaM)).toBe(10000);
    const [rev] = await db.select().from(payments).where(eq(payments.id, reversalId));
    expect(rev).toMatchObject({
      fromMemberId: benM,
      toMemberId: anaM,
      amountCentavos: 4000,
      currency: 'PHP',
      status: 'confirmed',
      reversalOfPaymentId: a.id,
    });
    expect(rev.resolvedAt).not.toBeNull();
    await expect(undoPayment(db, act(ana.id, a.id))).rejects.toThrow('This payment was already undone.');
    await expect(undoPayment(db, act(ana.id, reversalId))).rejects.toThrow("This payment can't be undone.");
  });

  it('undo is limited to the recipient and to confirmed payments', async () => {
    const a = await pay(ana.id, { fromMemberId: benM, toMemberId: anaM });
    await expect(undoPayment(db, act(ben.id, a.id))).rejects.toThrow('Only the person who received this payment can undo it.');
    const p = await benPays('10');
    await expect(undoPayment(db, act(ana.id, p.id))).rejects.toThrow('Only confirmed payments can be undone.');
  });

  it('a racing second undo maps to already undone', async () => {
    const a = await pay(ana.id, { fromMemberId: benM, toMemberId: anaM });
    const results = await Promise.allSettled([undoPayment(db, act(ana.id, a.id)), undoPayment(db, act(ana.id, a.id))]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(failed.reason.message).toBe('This payment was already undone.');
  });

  it('undo is blocked once the payer left', async () => {
    const a = await benPays('100');
    await confirmPayment(db, act(ana.id, a.id));
    await leaveGroup(db, { actorUserId: ben.id, groupId });
    await expect(undoPayment(db, act(ana.id, a.id))).rejects.toThrow(
      "Ben has left the group, so this payment can't be undone.",
    );
    expect((await getPaymentDetail(db, act(ana.id, a.id))).can.undo).toBe(false);
  });

  it('the recorder undoes while the recipient is a placeholder', async () => {
    await cyPaysAnaIou();
    const a = await pay(ana.id, { fromMemberId: anaM, toMemberId: cyM, amount: '100' });
    expect((await getPaymentDetail(db, act(ana.id, a.id))).can.undo).toBe(true);
    expect((await getPaymentDetail(db, act(ana.id, a.id))).undoneBy).toBeNull();
    await expect(undoPayment(db, act(ana.id, a.id))).resolves.toHaveProperty('reversalId');
    // The detail names the person who undid it (Ana, the payer), never the placeholder recipient.
    expect((await getPaymentDetail(db, act(ana.id, a.id))).undoneBy).toEqual({ id: anaM, name: 'Ana' });
  });

  it('every action writes one event', async () => {
    const a = await benPays('10');
    await confirmPayment(db, act(ana.id, a.id));
    const b = await benPays('10');
    await rejectPayment(db, act(ana.id, b.id));
    const c = await benPays('10');
    await cancelPayment(db, act(ben.id, c.id));
    await undoPayment(db, act(ana.id, a.id));
    for (const type of ['payment_recorded', 'payment_confirmed', 'payment_rejected', 'payment_cancelled', 'payment_undone']) {
      const events = await eventsOf(type);
      expect(events.length, type).toBe(type === 'payment_recorded' ? 3 : 1);
      expect(events[0].entityType).toBe('payment');
      expect((events[0].payload as { payment: { amountCentavos: number } }).payment.amountCentavos).toBe(1000);
    }
  });

  it('detail and list', async () => {
    const a = await benPays();
    expect((await getPaymentDetail(db, act(ana.id, a.id))).can).toEqual({ confirm: true, reject: true, cancel: false, undo: false });
    expect((await getPaymentDetail(db, act(ben.id, a.id))).can).toEqual({ confirm: false, reject: false, cancel: true, undo: false });

    const b = await pay(ana.id, { fromMemberId: benM, toMemberId: anaM, amount: '10' });
    const { reversalId } = await undoPayment(db, act(ana.id, b.id));
    const list = await listPayments(db, { actorUserId: ana.id, groupId });
    expect(list.map((p) => p.id)).not.toContain(reversalId);
    expect(list).toHaveLength(2);
    expect(list.find((p) => p.id === b.id)).toMatchObject({ undone: true, fromName: 'Ben', toName: 'Ana', fromMemberId: benM, toMemberId: anaM });
    expect(list.find((p) => p.id === a.id)?.undone).toBe(false);
    const rev = await getPaymentDetail(db, act(ana.id, reversalId));
    expect(rev).toMatchObject({ isReversal: true });
    expect(rev.can.undo).toBe(false);
    expect((await getPaymentDetail(db, act(ana.id, b.id))).undone).toBe(true);
  });

  it('hides payments from other groups and bad ids', async () => {
    const a = await benPays();
    const other = await createTestUser(db, { name: 'Zed' });
    const { groupId: g2 } = await createGroup(db, { actorUserId: other.id, actorName: 'Zed', name: 'Other' });
    await expect(getPaymentDetail(db, { actorUserId: other.id, groupId: g2, paymentId: a.id })).rejects.toThrow('Payment not found.');
    await expect(getProofLocation(db, { actorUserId: other.id, groupId: g2, paymentId: a.id })).rejects.toThrow('Payment not found.');
    await expect(getPaymentDetail(db, act(ana.id, 'nope'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getPaymentDetail(db, { actorUserId: other.id, groupId, paymentId: a.id })).rejects.toThrow('Group not found.');
  });

  describe('checkPaymentCreate', () => {
    const check = (userId: string, over: Parameters<typeof form>[0]) =>
      checkPaymentCreate(db, { actorUserId: userId, groupId, data: form(over) });

    it('accepts a fresh payment without inserting anything', async () => {
      await expect(check(ben.id, { fromMemberId: benM, toMemberId: anaM })).resolves.toEqual({ existing: null });
      expect(await db.select().from(payments)).toHaveLength(0);
    });

    it('rejects someone who is neither the payer nor the recipient', async () => {
      await expect(check(ben.id, { fromMemberId: cyM, toMemberId: anaM })).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });

    it('rejects an id that belongs to another person', async () => {
      const made = await benPays();
      await expect(
        checkPaymentCreate(db, {
          actorUserId: ana.id,
          groupId,
          data: form({ id: made.id, fromMemberId: benM, toMemberId: anaM }),
        }),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
    });

    it('signals a retry of your own id so the upload can be skipped', async () => {
      const made = await benPays();
      await expect(
        checkPaymentCreate(db, {
          actorUserId: ben.id,
          groupId,
          data: form({ id: made.id, fromMemberId: benM, toMemberId: anaM }),
        }),
      ).resolves.toEqual({ existing: { id: made.id, status: 'pending' } });
    });

    it('rejects more than what is owed', async () => {
      await expect(check(ben.id, { fromMemberId: benM, toMemberId: anaM, amount: '500' })).rejects.toMatchObject({
        code: 'INVALID',
        message: "More than what's owed. The most you can record is ₱100.00.",
      });
    });

    it('rejects a person who is not in this group', async () => {
      const other = await createTestUser(db, { name: 'Zed' });
      const { groupId: otherGroup } = await createGroup(db, { actorUserId: other.id, actorName: 'Zed', name: 'Other' });
      const zedM = (await getGroupView(db, { actorUserId: other.id, groupId: otherGroup })).viewer.memberId;
      await expect(check(ben.id, { fromMemberId: benM, toMemberId: zedM })).rejects.toMatchObject({
        code: 'INVALID',
      });
    });
  });
});
