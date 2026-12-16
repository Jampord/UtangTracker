import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import type { Db } from '@/db/types';
import { createGroup, getGroupView } from '@/features/groups/service';
import { joinAsNewMember } from '@/features/invites/service';
import * as membership from './membership';
import { addPlaceholder, unlinkMember } from './service';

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

  describe('unlinkMember', () => {
    const msg = "Only joined members who aren't admins can be unlinked.";

    it('refuses admins and unclaimed placeholders', async () => {
      const view = await getGroupView(db, { actorUserId: ana.id, groupId });
      const { memberId: ph } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
      await expect(
        unlinkMember(db, { actorUserId: ana.id, groupId, memberId: view.viewer.memberId }),
      ).rejects.toMatchObject({ code: 'INVALID', message: msg });
      await expect(unlinkMember(db, { actorUserId: ana.id, groupId, memberId: ph })).rejects.toMatchObject({
        code: 'INVALID',
        message: msg,
      });
    });

    it('non-member gets NOT_FOUND', async () => {
      const { memberId: ph } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' });
      await expect(
        unlinkMember(db, { actorUserId: outsider.id, groupId, memberId: ph }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('only admins unlink', async () => {
      const { inviteToken } = await getGroupView(db, { actorUserId: ana.id, groupId });
      const cara = await createTestUser(db, { name: 'Cara' });
      const ben = await createTestUser(db, { name: 'Ben' });
      await joinAsNewMember(db, { token: inviteToken, userId: cara.id, displayName: 'Cara' });
      await joinAsNewMember(db, { token: inviteToken, userId: ben.id, displayName: 'Ben' });
      const view = await getGroupView(db, { actorUserId: ana.id, groupId });
      const benId = view.members.find((m) => m.displayName === 'Ben')!.id;
      await expect(
        unlinkMember(db, { actorUserId: cara.id, groupId, memberId: benId }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Only admins can do that.' });
    });

    it('keeps the name and turns the member back into a placeholder', async () => {
      const { inviteToken } = await getGroupView(db, { actorUserId: ana.id, groupId });
      const ben = await createTestUser(db, { name: 'Ben' });
      await joinAsNewMember(db, { token: inviteToken, userId: ben.id, displayName: 'Ben' });
      const before = await getGroupView(db, { actorUserId: ana.id, groupId });
      const benId = before.members.find((m) => m.displayName === 'Ben')!.id;
      await unlinkMember(db, { actorUserId: ana.id, groupId, memberId: benId });
      const after = await getGroupView(db, { actorUserId: ana.id, groupId });
      expect(after.members.find((m) => m.id === benId)).toMatchObject({
        displayName: 'Ben',
        isPlaceholder: true,
      });
    });

    it("never touches a member of another group", async () => {
      const bob = await createTestUser(db, { name: 'Bob' });
      const { groupId: other } = await createGroup(db, { actorUserId: bob.id, actorName: 'Bob', name: 'Other' });
      const { inviteToken } = await getGroupView(db, { actorUserId: bob.id, groupId: other });
      const dan = await createTestUser(db, { name: 'Dan' });
      await joinAsNewMember(db, { token: inviteToken, userId: dan.id, displayName: 'Dan' });
      const otherView = await getGroupView(db, { actorUserId: bob.id, groupId: other });
      const danId = otherView.members.find((m) => m.displayName === 'Dan')!.id;
      await expect(
        unlinkMember(db, { actorUserId: ana.id, groupId, memberId: danId }),
      ).rejects.toMatchObject({ code: 'INVALID', message: msg });
      const after = await getGroupView(db, { actorUserId: bob.id, groupId: other });
      expect(after.members.find((m) => m.id === danId)?.isPlaceholder).toBe(false);
    });
  });
});
