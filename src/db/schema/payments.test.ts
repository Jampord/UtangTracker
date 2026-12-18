import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { isUniqueViolation } from '@/db/errors';
import type { Db } from '@/db/types';
import { groupMembers, groups, payments } from './app';

describe('payments constraints', () => {
  let db: Db;
  let groupId: string;
  let ana: string;
  let ben: string;

  const base = () => ({
    id: crypto.randomUUID(),
    groupId,
    fromMemberId: ana,
    toMemberId: ben,
    amountCentavos: 10000,
    status: 'pending' as const,
    createdByMemberId: ana,
  });

  beforeEach(async () => {
    db = await createTestDb();
    const user = await createTestUser(db);
    const [group] = await db.insert(groups).values({ name: 'Trip', createdByUserId: user.id }).returning();
    groupId = group.id;
    const [a] = await db
      .insert(groupMembers)
      .values({ groupId, userId: user.id, displayName: 'Ana', role: 'admin' })
      .returning();
    const [b] = await db.insert(groupMembers).values({ groupId, displayName: 'Ben' }).returning();
    ana = a.id;
    ben = b.id;
  });

  it('rejects a payment to yourself', async () => {
    await expect(db.insert(payments).values({ ...base(), toMemberId: ana })).rejects.toThrow();
  });

  it('rejects a zero amount', async () => {
    await expect(db.insert(payments).values({ ...base(), amountCentavos: 0 })).rejects.toThrow();
  });

  it('allows one reversal per payment', async () => {
    const [original] = await db.insert(payments).values(base()).returning();
    await db.insert(payments).values({ ...base(), reversalOfPaymentId: original.id });
    await expect(
      db.insert(payments).values({ ...base(), reversalOfPaymentId: original.id }),
    ).rejects.toSatisfy(isUniqueViolation);
  });
});
