import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { activityEvents, groupInvites, groupMembers } from '@/db/schema';
import * as membership from '@/features/members/membership';
import { createTestDb, createTestUser } from '../../../tests/helpers/test-db';
import type { Db } from '@/db/types';
import { createGroup, getGroupView } from '@/features/groups/service';
import { addPlaceholder, leaveGroup, unlinkMember } from '@/features/members/service';
import { claimPlaceholder, getInvitePreview, joinAsNewMember, regenerateInvite, resolveInvite } from './service';

describe('invites service', () => {
  let db: Db;
  let ana: { id: string };
  let ben: { id: string };
  let cara: { id: string };
  let groupId: string;
  let token: string;
  let benPh: string;
  let otherPh: string;

  afterEach(() => vi.restoreAllMocks());

  beforeEach(async () => {
    db = await createTestDb();
    ana = await createTestUser(db, { name: 'Ana' });
    ben = await createTestUser(db, { name: 'Ben' });
    cara = await createTestUser(db, { name: 'Cara' });
    ({ groupId } = await createGroup(db, { actorUserId: ana.id, actorName: 'Ana', name: 'Barkada 2016' }));
    ({ memberId: benPh } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Ben' }));
    ({ memberId: otherPh } = await addPlaceholder(db, { actorUserId: ana.id, groupId, displayName: 'Dino' }));
    ({ inviteToken: token } = await getGroupView(db, { actorUserId: ana.id, groupId }));
  });

  it('previews a group by token with its member count only', async () => {
    expect(await getInvitePreview(db, token)).toEqual({ groupName: 'Barkada 2016', memberCount: 3 });
    expect(await getInvitePreview(db, 'nope')).toBeNull();
  });

  it('treats unknown tokens as invalid', async () => {
    expect(await resolveInvite(db, { token: 'nope', userId: ben.id })).toEqual({ status: 'invalid' });
  });

  it('lists unclaimed placeholders to newcomers', async () => {
    expect(await resolveInvite(db, { token, userId: ben.id })).toEqual({
      status: 'open',
      groupId,
      groupName: 'Barkada 2016',
      placeholders: [
        { id: benPh, displayName: 'Ben' },
        { id: otherPh, displayName: 'Dino' },
      ],
    });
  });

  it('sends existing members straight to the group', async () => {
    expect(await resolveInvite(db, { token, userId: ana.id })).toEqual({ status: 'member', groupId });
  });

  it('claims a placeholder', async () => {
    await claimPlaceholder(db, { token, userId: ben.id, memberId: benPh });
    const view = await getGroupView(db, { actorUserId: ben.id, groupId });
    expect(view.members.find((m) => m.id === benPh)).toMatchObject({
      isPlaceholder: false,
      isYou: true,
      displayName: 'Ben',
    });
    expect(await resolveInvite(db, { token, userId: ben.id })).toEqual({ status: 'member', groupId });
  });

  it('rejects claims with an invalid token', async () => {
    await expect(
      claimPlaceholder(db, { token: 'nope', userId: ben.id, memberId: benPh }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'This invite link is no longer valid. Ask someone in the group for a new one.',
    });
  });

  it('lets only one of two people claim the same placeholder', async () => {
    const results = await Promise.allSettled([
      claimPlaceholder(db, { token, userId: ben.id, memberId: benPh }),
      claimPlaceholder(db, { token, userId: cara.id, memberId: benPh }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { code: 'CONFLICT', message: 'Someone already claimed this name.' },
    });
  });

  it('stops a member claiming a second placeholder', async () => {
    await claimPlaceholder(db, { token, userId: ben.id, memberId: benPh });
    await expect(
      claimPlaceholder(db, { token, userId: ben.id, memberId: otherPh }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: "You're already in this group." });
  });

  it('joins as a new member', async () => {
    await joinAsNewMember(db, { token, userId: cara.id, displayName: 'Cara' });
    expect(await resolveInvite(db, { token, userId: cara.id })).toEqual({ status: 'member', groupId });
  });

  it('rejects joining when already a member', async () => {
    await expect(
      joinAsNewMember(db, { token, userId: ana.id, displayName: 'Ana2' }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: "You're already in this group." });
  });

  it('points to the list when a newcomer picks a taken name', async () => {
    await expect(
      joinAsNewMember(db, { token, userId: cara.id, displayName: 'ben' }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Someone in this group is already called "Ben". If that\'s you, pick your name from the list.',
    });
  });

  it('treats revoked tokens as invalid', async () => {
    await db.update(groupInvites).set({ revokedAt: new Date() }).where(eq(groupInvites.token, token));
    expect(await resolveInvite(db, { token, userId: ben.id })).toEqual({ status: 'invalid' });
  });

  it('maps a user-index race on claim to already-in-group', async () => {
    await joinAsNewMember(db, { token, userId: ben.id, displayName: 'Benny' });
    vi.spyOn(membership, 'isActiveMember').mockResolvedValueOnce(false);
    await expect(
      claimPlaceholder(db, { token, userId: ben.id, memberId: benPh }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: "You're already in this group." });
  });

  it('maps a user-index race on join to already-in-group', async () => {
    await joinAsNewMember(db, { token, userId: ben.id, displayName: 'Benny' });
    vi.spyOn(membership, 'isActiveMember').mockResolvedValueOnce(false);
    await expect(
      joinAsNewMember(db, { token, userId: ben.id, displayName: 'Other' }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: "You're already in this group." });
  });

  it('maps a name race on join to the pick-from-list conflict', async () => {
    const real = membership.findActiveMemberByName;
    vi.spyOn(membership, 'findActiveMemberByName')
      .mockImplementationOnce(async () => undefined)
      .mockImplementation(real);
    await expect(
      joinAsNewMember(db, { token, userId: cara.id, displayName: 'ben' }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Someone in this group is already called "Ben". If that\'s you, pick your name from the list.',
    });
  });

  it('rejects a placeholder from another group', async () => {
    const bob = await createTestUser(db, { name: 'Bob' });
    const { groupId: other } = await createGroup(db, { actorUserId: bob.id, actorName: 'Bob', name: 'Other' });
    const { memberId: foreignPh } = await addPlaceholder(db, { actorUserId: bob.id, groupId: other, displayName: 'Eve' });
    await expect(claimPlaceholder(db, { token, userId: ben.id, memberId: foreignPh })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    const [row] = await db.select().from(groupMembers).where(eq(groupMembers.id, foreignPh));
    expect(row.userId).toBeNull();
  });

  describe('admin tools', () => {
    it('non-member gets NOT_FOUND on regenerate', async () => {
      await expect(regenerateInvite(db, { actorUserId: ben.id, groupId })).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });

    it('regenerating revokes the old link', async () => {
      const { token: fresh } = await regenerateInvite(db, { actorUserId: ana.id, groupId });
      expect(fresh).not.toBe(token);
      expect(await resolveInvite(db, { token, userId: ben.id })).toEqual({ status: 'invalid' });
      expect((await resolveInvite(db, { token: fresh, userId: ben.id })).status).toBe('open');
      const view = await getGroupView(db, { actorUserId: ana.id, groupId });
      expect(view.inviteToken).toBe(fresh);
    });

    it('only admins regenerate', async () => {
      await joinAsNewMember(db, { token, userId: cara.id, displayName: 'Cara' });
      await expect(regenerateInvite(db, { actorUserId: cara.id, groupId })).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Only admins can do that.',
      });
    });

    it('unlinks a wrongly claimed placeholder', async () => {
      await claimPlaceholder(db, { token, userId: ben.id, memberId: benPh });
      await unlinkMember(db, { actorUserId: ana.id, groupId, memberId: benPh });
      const r = await resolveInvite(db, { token, userId: ben.id });
      expect(r).toMatchObject({
        status: 'open',
        placeholders: expect.arrayContaining([{ id: benPh, displayName: 'Ben' }]),
      });
    });
  });

  describe('a group left without an admin', () => {
    async function adminlessGroup() {
      await leaveGroup(db, { actorUserId: ana.id, groupId });
    }
    const roleOf = async (userId: string) =>
      (await db.select().from(groupMembers).where(eq(groupMembers.userId, userId)))[0].role;
    const assigned = () =>
      db.select().from(activityEvents).where(eq(activityEvents.type, 'admin_assigned'));

    it('joining a group with no admin makes you admin', async () => {
      await adminlessGroup();
      await joinAsNewMember(db, { token, userId: ben.id, displayName: 'Bea' });
      expect(await roleOf(ben.id)).toBe('admin');
      expect(await assigned()).toHaveLength(1);
      expect((await assigned())[0].payload).toEqual({ name: 'Bea' });
      await joinAsNewMember(db, { token, userId: cara.id, displayName: 'Cara' });
      expect(await roleOf(cara.id)).toBe('member');
      expect(await assigned()).toHaveLength(1);
    });

    it('claiming a placeholder in a group with no admin makes you admin', async () => {
      await adminlessGroup();
      await claimPlaceholder(db, { token, userId: ben.id, memberId: otherPh });
      expect(await roleOf(ben.id)).toBe('admin');
      expect(await assigned()).toHaveLength(1);
    });
  });
});
