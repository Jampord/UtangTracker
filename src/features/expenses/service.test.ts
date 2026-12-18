import { and, eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { activityEvents, expenses, expenseSplits, groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { createGroup, getGroupView } from '@/features/groups/service';
import { addPlaceholder, leaveGroup } from '@/features/members/service';
import { disputeShare } from './disputes';
import { createPayment } from '@/features/payments/service';
import type { ExpenseInput } from './input';
import { createExpense, deleteExpense, getExpenseDetail, listExpenses, updateExpense } from './service';

describe('expense service', () => {
  let db: Db;
  let ana: { id: string };
  let groupId: string;
  let anaM: string;
  let benM: string;
  let cyM: string;

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada' }));
    anaM = (await getGroupView(db, { actorUserId: ana.id, groupId })).viewer.memberId;
    ({ memberId: benM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' }));
    ({ memberId: cyM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Cy' }));
  });

  function equal(amount: string, over: Partial<ExpenseInput> = {}): ExpenseInput {
    return {
      description: 'Samgyup',
      amount,
      payerMemberId: anaM,
      mode: 'equal',
      participantIds: [anaM, benM, cyM],
      exactAmounts: {},
      debtorMemberId: null,
      occurredOn: '2026-12-16',
      dueOn: null,
      ...over,
    };
  }

  async function create(data: ExpenseInput, opts: { expenseId?: string; confirmDuplicate?: boolean; userId?: string } = {}) {
    return createExpense(db, {
      actorUserId: opts.userId ?? ana.id,
      groupId,
      expenseId: opts.expenseId ?? crypto.randomUUID(),
      data,
      confirmDuplicate: opts.confirmDuplicate ?? false,
    });
  }

  async function splitsOf(expenseId: string) {
    const rows = await db.select().from(expenseSplits).where(eq(expenseSplits.expenseId, expenseId));
    return Object.fromEntries(rows.map((r) => [r.memberId, r.amountCentavos]));
  }

  async function eventsOf(type: string) {
    return db.select().from(activityEvents).where(and(eq(activityEvents.groupId, groupId), eq(activityEvents.type, type)));
  }

  async function joinAsUser(name: string) {
    const user = await createTestUser(db, { name });
    const [m] = await db
      .insert(groupMembers)
      .values({ groupId, userId: user.id, displayName: name, claimedAt: new Date() })
      .returning();
    return { user, memberId: m.id };
  }

  it('creates an equal split in join order', async () => {
    const r = await create(equal('100'));
    expect(r.status).toBe('created');
    const id = (r as { expenseId: string }).expenseId;
    expect(await splitsOf(id)).toEqual({ [anaM]: 3334, [benM]: 3333, [cyM]: 3333 });
    expect(await eventsOf('expense_created')).toHaveLength(1);
  });

  it('creates an IOU', async () => {
    const r = await create(equal('500', { mode: 'iou', participantIds: [], debtorMemberId: benM }));
    const id = (r as { expenseId: string }).expenseId;
    const [row] = await db.select().from(expenses).where(eq(expenses.id, id));
    expect(row.splitType).toBe('exact');
    expect(await splitsOf(id)).toEqual({ [benM]: 50000 });
    expect((await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id })).mode).toBe('iou');
  });

  it('creates exact splits that add up', async () => {
    const r = await create(equal('1000', { mode: 'exact', exactAmounts: { [benM]: '600', [cyM]: '400', [anaM]: '' } }));
    const id = (r as { expenseId: string }).expenseId;
    expect(await splitsOf(id)).toEqual({ [benM]: 60000, [cyM]: 40000 });
    expect((await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id })).mode).toBe('exact');
  });

  it("rejects exact splits that don't add up", async () => {
    await expect(create(equal('1000', { mode: 'exact', exactAmounts: { [benM]: '600', [cyM]: '300' } }))).rejects.toMatchObject({
      code: 'INVALID',
      message: 'The amounts add up to ₱900.00, but the total is ₱1,000.00.',
    });
  });

  it('rejects a payer from another group', async () => {
    const { groupId: other } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Other' });
    const { memberId: stranger } = await addPlaceholder(db, { actorUserId: ana.id, groupId: other, displayName: 'Zed' });
    await expect(create(equal('100', { payerMemberId: stranger }))).rejects.toMatchObject({
      code: 'INVALID',
      message: "That person isn't in this group anymore.",
    });
  });

  it('rejects a member who left', async () => {
    await db.update(groupMembers).set({ leftAt: new Date() }).where(eq(groupMembers.id, benM));
    await expect(create(equal('100'))).rejects.toMatchObject({
      code: 'INVALID',
      message: "That person isn't in this group anymore.",
    });
  });

  it('a non-member cannot create', async () => {
    const out = await createTestUser(db, { name: 'Out' });
    await expect(create(equal('100'), { userId: out.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('same id twice creates one expense', async () => {
    const expenseId = crypto.randomUUID();
    expect(await create(equal('100'), { expenseId })).toEqual({ status: 'created', expenseId });
    expect(await create(equal('100'), { expenseId })).toEqual({ status: 'created', expenseId });
    expect(await db.select().from(expenses)).toHaveLength(1);
    expect(await eventsOf('expense_created')).toHaveLength(1);
  });

  it('two concurrent creates with the same id make one expense', async () => {
    const expenseId = crypto.randomUUID();
    const results = await Promise.all([create(equal('100'), { expenseId }), create(equal('100'), { expenseId })]);
    expect(results).toEqual([
      { status: 'created', expenseId },
      { status: 'created', expenseId },
    ]);
    expect(await db.select().from(expenses)).toHaveLength(1);
  });

  it("an id used by someone else's expense is rejected", async () => {
    const expenseId = crypto.randomUUID();
    await create(equal('100'), { expenseId });
    const ben = await joinAsUser('Benny');
    await expect(create(equal('100', { payerMemberId: ben.memberId }), { expenseId, userId: ben.user.id })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('warns about a likely duplicate', async () => {
    await create(equal('300'));
    const second = await create(equal('300', { description: 'Again' }));
    expect(second).toMatchObject({
      status: 'possible_duplicate',
      match: { creatorName: 'Ana', isYou: true, totalCentavos: 30000, currency: 'PHP', description: 'Samgyup' },
    });
    expect(await db.select().from(expenses)).toHaveLength(1);
    expect((await create(equal('300'), { confirmDuplicate: true })).status).toBe('created');
    expect(await db.select().from(expenses)).toHaveLength(2);
  });

  it('no warning after 30 minutes', async () => {
    await create(equal('300'));
    await db.update(expenses).set({ createdAt: sql`now() - interval '31 minutes'` });
    expect((await create(equal('300'))).status).toBe('created');
  });

  it('only the creator can edit or delete', async () => {
    const r = await create(equal('100'));
    const id = (r as { expenseId: string }).expenseId;
    const ben = await joinAsUser('Benny');
    const detail = await getExpenseDetail(db, { actorUserId: ben.user.id, groupId, expenseId: id });
    expect(detail.canEdit).toBe(false);
    const forbidden = { code: 'FORBIDDEN', message: 'Only the person who added this expense can change it.' };
    await expect(
      updateExpense(db, { actorUserId: ben.user.id, groupId, expenseId: id, data: equal('200'), expectedUpdatedAt: detail.updatedAt }),
    ).rejects.toMatchObject(forbidden);
    await expect(deleteExpense(db, { actorUserId: ben.user.id, groupId, expenseId: id })).rejects.toMatchObject(forbidden);
  });

  it('edit recomputes splits and records before and after', async () => {
    const r = await create(equal('100'));
    const id = (r as { expenseId: string }).expenseId;
    const detail = await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id });
    await updateExpense(db, { actorUserId: ana.id, groupId, expenseId: id, data: equal('200'), expectedUpdatedAt: detail.updatedAt });
    expect(await splitsOf(id)).toEqual({ [anaM]: 6667, [benM]: 6667, [cyM]: 6666 });
    const [event] = await eventsOf('expense_updated');
    const payload = event.payload as { before: { totalCentavos: number }; after: { totalCentavos: number } };
    expect(payload.before.totalCentavos).toBe(10000);
    expect(payload.after.totalCentavos).toBe(20000);
    const after = await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id });
    expect(after.updatedAt).not.toBe(detail.updatedAt);
  });

  it('edit with a stale updatedAt is rejected', async () => {
    const r = await create(equal('100'));
    const id = (r as { expenseId: string }).expenseId;
    const detail = await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id });
    await updateExpense(db, { actorUserId: ana.id, groupId, expenseId: id, data: equal('150'), expectedUpdatedAt: detail.updatedAt });
    await expect(
      updateExpense(db, { actorUserId: ana.id, groupId, expenseId: id, data: equal('200'), expectedUpdatedAt: detail.updatedAt }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Someone changed this expense while you were editing. Reload to see the latest.',
    });
  });

  it('delete hides the expense from the list', async () => {
    const r = await create(equal('100'));
    const id = (r as { expenseId: string }).expenseId;
    await deleteExpense(db, { actorUserId: ana.id, groupId, expenseId: id });
    expect(await listExpenses(db, { actorUserId: ana.id, groupId })).toEqual([]);
    await expect(getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Expense not found.',
    });
    expect(await eventsOf('expense_deleted')).toHaveLength(1);
  });

  it('missing, malformed and other-group ids are not found', async () => {
    await expect(getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: 'nope' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: crypto.randomUUID() })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    const r = await create(equal('100'));
    const id = (r as { expenseId: string }).expenseId;
    const { groupId: other } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Other' });
    await expect(getExpenseDetail(db, { actorUserId: ana.id, groupId: other, expenseId: id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it("viewerShare from the viewer's side", async () => {
    await create(equal('300'));
    const ben = await joinAsUser('Dee');
    const [mine] = await listExpenses(db, { actorUserId: ana.id, groupId });
    expect(mine.viewerShare).toEqual({ kind: 'lent', amountCentavos: 20000 });
    expect(mine.payerName).toBe('Ana');
    const [theirs] = await listExpenses(db, { actorUserId: ben.user.id, groupId });
    expect(theirs.viewerShare).toEqual({ kind: 'none', amountCentavos: 0 });
    await db.update(groupMembers).set({ userId: (await createTestUser(db, { name: 'B' })).id }).where(eq(groupMembers.id, benM));
    const benUser = (await db.select().from(groupMembers).where(eq(groupMembers.id, benM)))[0].userId!;
    const [bens] = await listExpenses(db, { actorUserId: benUser, groupId });
    expect(bens.viewerShare).toEqual({ kind: 'owe', amountCentavos: 10000 });
  });

  it('a member who left still shows by name on old expenses', async () => {
    const { user: ben2, memberId: deeM } = await joinAsUser('Dee');
    const r = await create(equal('100', { payerMemberId: deeM, participantIds: [deeM] }));
    const id = (r as { expenseId: string }).expenseId;
    await leaveGroup(db, { actorUserId: ben2.id, groupId });
    const detail = await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id });
    expect(detail.payer.name).toBe('Dee');
    expect(detail.splits.map((s) => s.name)).toEqual(['Dee']);
  });

  it('lists newest first and shows names of people who left', async () => {
    await create(equal('100', { description: 'Old', occurredOn: '2026-12-01' }));
    await create(equal('200', { description: 'New', occurredOn: '2026-12-10', payerMemberId: benM }));
    await db.update(groupMembers).set({ leftAt: new Date() }).where(eq(groupMembers.id, benM));
    const list = await listExpenses(db, { actorUserId: ana.id, groupId });
    expect(list.map((e) => e.description)).toEqual(['New', 'Old']);
    expect(list[0].payerName).toBe('Ben');
  });

  describe('disputes and edit rights', () => {
    async function claim(memberId: string, name: string) {
      const user = await createTestUser(db, { name });
      await db.update(groupMembers).set({ userId: user.id, claimedAt: new Date() }).where(eq(groupMembers.id, memberId));
      return user;
    }
    const dispute = (userId: string, expenseId: string, reason = 'Not mine') =>
      disputeShare(db, { actorUserId: userId, groupId, expenseId, reason });
    const edit = async (id: string, data: ExpenseInput) => {
      const d = await getExpenseDetail(db, { actorUserId: ana.id, groupId, expenseId: id });
      return updateExpense(db, { actorUserId: ana.id, groupId, expenseId: id, data, expectedUpdatedAt: d.updatedAt });
    };
    async function disputeRows(id: string) {
      const rows = await db.select().from(expenseSplits).where(eq(expenseSplits.expenseId, id));
      return Object.fromEntries(rows.map((r) => [r.memberId, r.disputeReason]));
    }

    it('an edit keeps disputes on unchanged shares', async () => {
      const ben = await claim(benM, 'Ben');
      const id = ((await create(equal('300'))) as { expenseId: string }).expenseId;
      await dispute(ben.id, id, 'Skipped dessert');
      await edit(id, equal('300', { description: 'Samgyup night' }));
      expect(await disputeRows(id)).toMatchObject({ [benM]: 'Skipped dessert' });
      expect(await eventsOf('dispute_cleared')).toHaveLength(0);
    });

    it('changing the disputed share clears it', async () => {
      const ben = await claim(benM, 'Ben');
      const id = ((await create(equal('300'))) as { expenseId: string }).expenseId;
      await dispute(ben.id, id);
      await edit(id, equal('300', { mode: 'exact', exactAmounts: { [anaM]: '100', [benM]: '50', [cyM]: '150' } }));
      expect((await disputeRows(id))[benM]).toBeNull();
      const [event] = await eventsOf('dispute_cleared');
      expect(event.payload).toMatchObject({ name: 'Ben' });
      expect(await eventsOf('dispute_cleared')).toHaveLength(1);
    });

    it('removing the disputed member clears the dispute', async () => {
      const ben = await claim(benM, 'Ben');
      const id = ((await create(equal('300'))) as { expenseId: string }).expenseId;
      await dispute(ben.id, id);
      await edit(id, equal('300', { participantIds: [anaM, cyM] }));
      expect(await eventsOf('dispute_cleared')).toHaveLength(1);
      expect(await splitsOf(id)).not.toHaveProperty(benM);
    });

    it("changing someone else's share keeps the dispute", async () => {
      const ben = await claim(benM, 'Ben');
      const id = ((await create(equal('300', { mode: 'exact', exactAmounts: { [anaM]: '100', [benM]: '100', [cyM]: '100' } }))) as {
        expenseId: string;
      }).expenseId;
      await dispute(ben.id, id);
      await edit(id, equal('300', { mode: 'exact', exactAmounts: { [anaM]: '50', [benM]: '100', [cyM]: '150' } }));
      expect((await disputeRows(id))[benM]).toBe('Not mine');
      expect(await eventsOf('dispute_cleared')).toHaveLength(0);
    });

    it('the payer edits once the creator left', async () => {
      const ben = await joinAsUser('Ben2');
      const cy = await joinAsUser('Cy2');
      const id = ((await create(
        equal('200', { payerMemberId: cy.memberId, participantIds: [ben.memberId, cy.memberId] }),
        { userId: ben.user.id },
      )) as { expenseId: string }).expenseId;
      await createPayment(db, {
        actorUserId: cy.user.id,
        groupId,
        data: { id: crypto.randomUUID(), fromMemberId: ben.memberId, toMemberId: cy.memberId, amount: '100', referenceNo: '', note: '' },
        proofPublicId: null,
      });
      const before = await getExpenseDetail(db, { actorUserId: cy.user.id, groupId, expenseId: id });
      expect(before.canEdit).toBe(false);
      expect(before.canDelete).toBe(false);
      await leaveGroup(db, { actorUserId: ben.user.id, groupId });
      const detail = await getExpenseDetail(db, { actorUserId: cy.user.id, groupId, expenseId: id });
      expect(detail.canEdit).toBe(true);
      // Editing passes to the payer, but only the creator may delete.
      expect(detail.canDelete).toBe(false);
      await updateExpense(db, {
        actorUserId: cy.user.id,
        groupId,
        expenseId: id,
        data: equal('200', { description: 'Fixed', payerMemberId: cy.memberId, participantIds: [cy.memberId] }),
        expectedUpdatedAt: detail.updatedAt,
      });
      await expect(deleteExpense(db, { actorUserId: cy.user.id, groupId, expenseId: id })).rejects.toMatchObject({
        message: 'Only the person who added this expense can change it.',
      });
    });
  });
});
