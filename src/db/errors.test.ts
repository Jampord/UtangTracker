import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../tests/helpers/test-db';
import { isUniqueViolationOn } from '@/db/errors';
import type { Db } from '@/db/types';
import { groupMembers, groups } from '@/db/schema';

describe('isUniqueViolationOn', () => {
  const pgError = Object.assign(new Error('dup'), { code: '23505', constraint: 'group_members_user_uq' });

  it('matches a node-postgres-shaped error', () => {
    expect(isUniqueViolationOn(pgError, 'group_members_user_uq')).toBe(true);
    expect(isUniqueViolationOn(pgError, 'group_members_name_uq')).toBe(false);
  });

  it('matches an error wrapped as Drizzle does', () => {
    const wrapped = new Error('Failed query', { cause: pgError });
    expect(isUniqueViolationOn(wrapped, 'group_members_user_uq')).toBe(true);
    expect(isUniqueViolationOn(wrapped, 'group_members_name_uq')).toBe(false);
  });

  it('is false for non-unique errors, even with a matching constraint', () => {
    expect(isUniqueViolationOn(new Error('x'), 'group_members_user_uq')).toBe(false);
    expect(
      isUniqueViolationOn(Object.assign(new Error('fk'), { code: '23503', constraint: 'group_members_user_uq' }), 'group_members_user_uq'),
    ).toBe(false);
  });

  describe('with a real PGlite violation', () => {
    let db: Db;
    beforeEach(async () => {
      db = await createTestDb();
    });

    async function setup() {
      const user = await createTestUser(db);
      const [group] = await db.insert(groups).values({ name: 'G', createdByUserId: user.id }).returning();
      await db.insert(groupMembers).values({ groupId: group.id, userId: user.id, displayName: 'One' });
      return { user, groupId: group.id };
    }

    it('names the user index', async () => {
      const { user, groupId } = await setup();
      const err = await db
        .insert(groupMembers)
        .values({ groupId, userId: user.id, displayName: 'Two' })
        .then(() => null, (e: unknown) => e);
      expect(isUniqueViolationOn(err, 'group_members_user_uq')).toBe(true);
      expect(isUniqueViolationOn(err, 'group_members_name_uq')).toBe(false);
    });

    it('names the display-name index', async () => {
      const { groupId } = await setup();
      const err = await db
        .insert(groupMembers)
        .values({ groupId, displayName: 'ONE' })
        .then(() => null, (e: unknown) => e);
      expect(isUniqueViolationOn(err, 'group_members_name_uq')).toBe(true);
      expect(isUniqueViolationOn(err, 'group_members_user_uq')).toBe(false);
    });
  });
});
