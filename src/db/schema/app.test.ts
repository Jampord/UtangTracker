import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import { isUniqueViolation } from '@/db/errors';
import type { Db } from '@/db/types';
import { groupInvites, groupMembers, groups } from './app';

describe('app schema constraints', () => {
  let db: Db;
  let groupId: string;
  let adminId: string;
  let adminUserId: string;

  beforeEach(async () => {
    db = await createTestDb();
    const admin = await createTestUser(db);
    adminUserId = admin.id;
    const [group] = await db
      .insert(groups)
      .values({ name: 'Trip', createdByUserId: admin.id })
      .returning();
    groupId = group.id;
    const [member] = await db
      .insert(groupMembers)
      .values({ groupId, userId: admin.id, displayName: 'Admin', role: 'admin' })
      .returning();
    adminId = member.id;
  });

  it('allows one active invite per group', async () => {
    await db.insert(groupInvites).values({ groupId, token: 'a', createdByMemberId: adminId });
    const second = db
      .insert(groupInvites)
      .values({ groupId, token: 'b', createdByMemberId: adminId });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('allows a new invite once the old one is revoked', async () => {
    await db.insert(groupInvites).values({ groupId, token: 'a', createdByMemberId: adminId });
    await db.update(groupInvites).set({ revokedAt: new Date() }).where(eq(groupInvites.token, 'a'));
    await expect(
      db.insert(groupInvites).values({ groupId, token: 'b', createdByMemberId: adminId }),
    ).resolves.toBeDefined();
  });

  it('rejects display names that differ only by case', async () => {
    await db.insert(groupMembers).values({ groupId, displayName: 'Ben' });
    await expect(
      db.insert(groupMembers).values({ groupId, displayName: 'ben' }),
    ).rejects.toSatisfy(isUniqueViolation);
  });

  it('frees a name once that member has left', async () => {
    await db.insert(groupMembers).values({ groupId, displayName: 'Ben' });
    await db
      .update(groupMembers)
      .set({ leftAt: new Date() })
      .where(eq(groupMembers.displayName, 'Ben'));
    await expect(
      db.insert(groupMembers).values({ groupId, displayName: 'ben' }),
    ).resolves.toBeDefined();
  });

  it('allows many placeholders but one active membership per user', async () => {
    const u = await createTestUser(db);
    await db.insert(groupMembers).values([
      { groupId, displayName: 'P1' },
      { groupId, displayName: 'P2' },
    ]);
    await db.insert(groupMembers).values({ groupId, userId: u.id, displayName: 'Ana' });
    await expect(
      db.insert(groupMembers).values({ groupId, userId: u.id, displayName: 'Ana 2' }),
    ).rejects.toSatisfy(isUniqueViolation);
    expect(adminUserId).toBeDefined();
  });

  it('isUniqueViolation is false for other errors', () => {
    expect(isUniqueViolation(new Error('x'))).toBe(false);
  });

  it('isUniqueViolation sees a code on err.cause', () => {
    expect(isUniqueViolation({ cause: { code: '23505' } })).toBe(true);
  });
});
