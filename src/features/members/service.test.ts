import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import type { Db } from '@/db/types';
import { createGroup, getGroupView } from '@/features/groups/service';
import * as membership from './membership';
import { addPlaceholder } from './service';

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
});
