import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import type { Db } from '@/db/types';
import { groupMembers } from '@/db/schema';
import { createGroup, getGroupView, listGroupsForUser, renameGroup } from './service';

describe('groups service', () => {
  let db: Db;
  let ana: { id: string };

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
  });

  it('creates a group with the creator as admin and an active invite', async () => {
    const { groupId } = await createGroup(db, {
      actorUserId: ana.id,
      actorName: 'Ana',
      name: ' Barkada  2016 ',
    });
    const view = await getGroupView(db, { actorUserId: ana.id, groupId });
    expect(view.name).toBe('Barkada 2016');
    expect(view.members).toEqual([
      expect.objectContaining({ displayName: 'Ana', role: 'admin', isPlaceholder: false, isYou: true }),
    ]);
    expect(view.inviteToken).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(await listGroupsForUser(db, ana.id)).toEqual([
      { id: groupId, name: 'Barkada 2016', memberCount: 1 },
    ]);
  });

  it('rejects a blank group name', async () => {
    await expect(
      createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: '   ' }),
    ).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('hides the group from non-members', async () => {
    const outsider = await createTestUser(db, { name: 'Out' });
    const { groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'G' });
    await expect(getGroupView(db, { actorUserId: outsider.id, groupId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('lets only admins rename', async () => {
    const ben = await createTestUser(db, { name: 'Ben' });
    const { groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'G' });
    await db.insert(groupMembers).values({
      groupId,
      userId: ben.id,
      displayName: 'Ben',
      role: 'member',
      claimedAt: new Date(),
    });
    await expect(renameGroup(db, { actorUserId: ben.id, groupId, name: 'X' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await renameGroup(db, { actorUserId: ana.id, groupId, name: 'Barkada' });
    expect((await getGroupView(db, { actorUserId: ana.id, groupId })).name).toBe('Barkada');
  });

  it('excludes left groups and counts only active members', async () => {
    const { groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'G' });
    await db.insert(groupMembers).values({ groupId, displayName: 'Placeholder', role: 'member' });
    await db.insert(groupMembers).values({
      groupId,
      displayName: 'Gone',
      role: 'member',
      leftAt: new Date(),
    });
    expect(await listGroupsForUser(db, ana.id)).toEqual([{ id: groupId, name: 'G', memberCount: 2 }]);
    const view = await getGroupView(db, { actorUserId: ana.id, groupId });
    expect(view.members.find((m) => m.displayName === 'Placeholder')?.isPlaceholder).toBe(true);
  });

  it('excludes groups the user left', async () => {
    const { groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'G' });
    await db
      .update(groupMembers)
      .set({ leftAt: new Date() })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, ana.id)));
    expect(await listGroupsForUser(db, ana.id)).toEqual([]);
  });

  it('counts members per group with other groups present', async () => {
    const bob = await createTestUser(db, { name: 'Bob' });
    const { groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Mine' });
    await db.insert(groupMembers).values({ groupId, displayName: 'Ben', role: 'member' });
    const { groupId: other } = await createGroup(db, { actorUserId: bob.id, actorName: 'Bob', name: 'Theirs' });
    for (const n of ['A', 'B', 'C', 'D']) {
      await db.insert(groupMembers).values({ groupId: other, displayName: n, role: 'member' });
    }
    expect(await listGroupsForUser(db, ana.id)).toEqual([{ id: groupId, name: 'Mine', memberCount: 2 }]);
  });
});
