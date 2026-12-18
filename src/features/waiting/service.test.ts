import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { groupMembers } from '@/db/schema';
import type { Db } from '@/db/types';
import { getHomeSummary } from '@/features/balances/service';
import { disputeShare } from '@/features/expenses/disputes';
import { createExpense } from '@/features/expenses/service';
import { createGroup, getGroupView } from '@/features/groups/service';
import { confirmPayment, createPayment } from '@/features/payments/service';
import { listWaiting } from './service';

describe('waiting list', () => {
  let db: Db;
  let ana: { id: string };
  let ben: { id: string };
  let cy: { id: string };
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
    const c = await joinAsUser('Cy');
    ben = b.user;
    cy = c.user;
    benM = b.memberId;
    cyM = c.memberId;
  });

  it('lists payments to confirm and disputes to fix', async () => {
    const expenseId = crypto.randomUUID();
    await createExpense(db, {
      actorUserId: ana.id,
      groupId,
      expenseId,
      confirmDuplicate: true,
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
    const paymentId = crypto.randomUUID();
    await createPayment(db, {
      actorUserId: ben.id,
      groupId,
      proofPublicId: null,
      data: { id: paymentId, fromMemberId: benM, toMemberId: anaM, amount: '100', referenceNo: '', note: '' },
    });
    await disputeShare(db, { actorUserId: cy.id, groupId, expenseId, reason: 'Not mine' });

    const items = await listWaiting(db, { actorUserId: ana.id, groupId });
    expect(items).toEqual([
      {
        kind: 'confirm_payment',
        paymentId,
        fromMemberId: benM,
        fromName: 'Ben',
        amountCentavos: 10000,
        currency: 'PHP',
        createdAt: expect.any(String),
      },
      { kind: 'dispute', expenseId, description: 'Samgyup', disputerName: 'Cy', reason: 'Not mine' },
    ]);
    expect(await listWaiting(db, { actorUserId: ben.id, groupId })).toEqual([]);
    expect(await listWaiting(db, { actorUserId: cy.id, groupId })).toEqual([]);
    const count = async () =>
      (await getHomeSummary(db, ana.id)).groups.find((g) => g.id === groupId)!.waitingCount;
    expect(await count()).toBe(2);

    await confirmPayment(db, { actorUserId: ana.id, groupId, paymentId });
    expect((await listWaiting(db, { actorUserId: ana.id, groupId })).map((i) => i.kind)).toEqual(['dispute']);
    expect(await count()).toBe(1);
  });
});
