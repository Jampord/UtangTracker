import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import type { Db } from '@/db/types';
import type { ExpenseInput } from '@/features/expenses/input';
import { disputeShare } from '@/features/expenses/disputes';
import { createExpense } from '@/features/expenses/service';
import { createGroup, getGroupView } from '@/features/groups/service';
import { claimPlaceholder } from '@/features/invites/service';
import { addPlaceholder } from '@/features/members/service';
import { createPayment } from '@/features/payments/service';
import { getAppUrl } from '@/env';
import { getGroupSingils, getHomeSingils } from './service';

describe('singil service', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', 'postgres://x');
    vi.stubEnv('BETTER_AUTH_SECRET', 'x'.repeat(32));
    vi.stubEnv('BETTER_AUTH_URL', 'https://mua.example.com');
    vi.stubEnv('EMAIL_DRIVER', 'file');
    vi.stubEnv('VERCEL_ENV', '');
  });
  afterAll(() => vi.unstubAllEnvs());

  let db: Db;
  let ana: { id: string };
  let groupId: string;
  let anaM: string;
  let benM: string;
  let cyM: string;
  let token: string;

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada' }));
    ({ memberId: benM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' }));
    ({ memberId: cyM } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Cy' }));
    const view = await getGroupView(db, { actorUserId: ana.id, groupId });
    anaM = view.viewer.memberId;
    token = view.inviteToken;
  });

  function input(description: string, amount: string, over: Partial<ExpenseInput> = {}): ExpenseInput {
    return {
      description,
      amount,
      payerMemberId: anaM,
      mode: 'equal',
      participantIds: [anaM, benM],
      exactAmounts: {},
      debtorMemberId: null,
      occurredOn: '2026-12-16',
      dueOn: null,
      ...over,
    };
  }

  async function add(data: ExpenseInput, gid = groupId) {
    const r = await createExpense(db, {
      actorUserId: ana.id,
      groupId: gid,
      expenseId: crypto.randomUUID(),
      data,
      confirmDuplicate: true,
    });
    return (r as { expenseId: string }).expenseId;
  }

  async function claimBen() {
    const ben = await createTestUser(db, { name: 'Ben' });
    await claimPlaceholder(db, { token, userId: ben.id, memberId: benM });
    return ben;
  }

  const benLogs = (userId: string, amount: string, gid = groupId, from = benM, to = anaM) =>
    createPayment(db, {
      actorUserId: userId,
      groupId: gid,
      data: { id: crypto.randomUUID(), fromMemberId: from, toMemberId: to, amount, referenceNo: '', note: '' },
      proofPublicId: null,
    });

  it('builds a message for each person who owes you', async () => {
    await add(input('Samgyup', '300'));
    const text = (await getGroupSingils(db, { actorUserId: ana.id, groupId })).get(benM)!.text;
    expect(text.startsWith('Hi Ben! Singil lang 😅 You owe me ₱150 for Samgyup in Barkada.')).toBe(true);
    expect(text.endsWith(`${getAppUrl()}/join/${token}`)).toBe(true);
  });

  it('has no Singil for what you owe or for settled people', async () => {
    await add(input('Samgyup', '300'));
    await add(input('Grab', '100', { payerMemberId: cyM, participantIds: [anaM, cyM] }));
    const singils = await getGroupSingils(db, { actorUserId: ana.id, groupId });
    expect(singils.has(cyM)).toBe(false);
    expect([...singils.keys()]).toEqual([benM]);
  });

  it('lowers the amount for pending payments and can hide it', async () => {
    await add(input('Samgyup', '300'));
    const ben = await claimBen();
    await benLogs(ben.id, '100');
    let singils = await getGroupSingils(db, { actorUserId: ana.id, groupId });
    expect(singils.get(benM)!.text).toContain('You owe me ₱50 ');
    await benLogs(ben.id, '50');
    singils = await getGroupSingils(db, { actorUserId: ana.id, groupId });
    expect(singils.has(benM)).toBe(false);
  });

  it('leaves out a disputed share', async () => {
    await add(input('Samgyup', '300'));
    const ben = await claimBen();
    const second = await add(input('Grab', '100'));
    await disputeShare(db, { actorUserId: ben.id, groupId, expenseId: second, reason: 'Not me' });
    const text = (await getGroupSingils(db, { actorUserId: ana.id, groupId })).get(benM)!.text;
    expect(text).toContain('for Samgyup in Barkada');
    expect(text).not.toContain('Grab');
  });

  it('gives members with an account the group link', async () => {
    await add(input('Samgyup', '300'));
    await claimBen();
    const text = (await getGroupSingils(db, { actorUserId: ana.id, groupId })).get(benM)!.text;
    expect(text.endsWith(`${getAppUrl()}/groups/${groupId}`)).toBe(true);
  });

  it('lists one per group on home', async () => {
    const ben = await claimBen();
    await add(input('Samgyup', '300'));
    const { groupId: g2 } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Office' });
    const v2 = await getGroupView(db, { actorUserId: ana.id, groupId: g2 });
    const { inviteToken } = v2;
    const { memberId: ben2 } = await addPlaceholder(db, { actorUserId: ana.id, groupId: g2, displayName: 'Ben' });
    await claimPlaceholder(db, { token: inviteToken, userId: ben.id, memberId: ben2 });
    await add(input('Lunch', '200', { payerMemberId: v2.viewer.memberId, participantIds: [v2.viewer.memberId, ben2] }), g2);
    const list = (await getHomeSingils(db, ana.id)).get(ben.id)!;
    expect(list).toHaveLength(2);
    expect(list.map((s) => s.groupName).sort()).toEqual(['Barkada', 'Office']);
  });
});
