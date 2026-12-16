import { sql } from 'drizzle-orm';
import { boolean, index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const memberRole = pgEnum('member_role', ['admin', 'member']);

export const groups = pgTable('groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  simplifyDebts: boolean('simplify_debts').notNull().default(false),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdByUserId: text('created_by_user_id')
    .notNull()
    .references(() => user.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const groupMembers = pgTable(
  'group_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    userId: text('user_id').references(() => user.id),
    displayName: text('display_name').notNull(),
    role: memberRole('role').notNull().default('member'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    claimedAt: timestamp('claimed_at', { withTimezone: true }),
    leftAt: timestamp('left_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('group_members_user_uq')
      .on(t.groupId, t.userId)
      .where(sql`${t.userId} is not null and ${t.leftAt} is null`),
    uniqueIndex('group_members_name_uq')
      .on(t.groupId, sql`lower(${t.displayName})`)
      .where(sql`${t.leftAt} is null`),
    index('group_members_user_idx').on(t.userId),
  ],
);

export const groupInvites = pgTable(
  'group_invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    token: text('token').notNull().unique(),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => groupMembers.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('group_invites_active_uq').on(t.groupId).where(sql`${t.revokedAt} is null`)],
);
