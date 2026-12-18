import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const memberRole = pgEnum('member_role', ['admin', 'member']);
export const splitType = pgEnum('split_type', ['equal', 'exact']);
export const paymentStatus = pgEnum('payment_status', ['pending', 'confirmed', 'rejected', 'cancelled']);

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

export const expenses = pgTable(
  'expenses',
  {
    // Generated on the client, so a retried create is recognised (no default).
    id: uuid('id').primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    payerMemberId: uuid('payer_member_id')
      .notNull()
      .references(() => groupMembers.id),
    description: text('description').notNull(),
    totalCentavos: bigint('total_centavos', { mode: 'number' }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('PHP'),
    splitType: splitType('split_type').notNull(),
    occurredOn: date('occurred_on', { mode: 'string' }).notNull(),
    dueOn: date('due_on', { mode: 'string' }),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => groupMembers.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    index('expenses_group_idx').on(t.groupId, t.occurredOn),
    check('expenses_total_positive', sql`${t.totalCentavos} > 0`),
  ],
);

export const expenseSplits = pgTable(
  'expense_splits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    expenseId: uuid('expense_id')
      .notNull()
      .references(() => expenses.id),
    memberId: uuid('member_id')
      .notNull()
      .references(() => groupMembers.id),
    amountCentavos: bigint('amount_centavos', { mode: 'number' }).notNull(),
    disputedAt: timestamp('disputed_at', { withTimezone: true }),
    disputeReason: text('dispute_reason'),
  },
  (t) => [
    uniqueIndex('expense_splits_member_uq').on(t.expenseId, t.memberId),
    check('expense_splits_amount_nonnegative', sql`${t.amountCentavos} >= 0`),
  ],
);

export const activityEvents = pgTable(
  'activity_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    actorMemberId: uuid('actor_member_id')
      .notNull()
      .references(() => groupMembers.id),
    type: text('type').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    payload: jsonb('payload').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('activity_events_group_idx').on(t.groupId, t.createdAt)],
);

export const payments = pgTable(
  'payments',
  {
    // Generated on the client, so a retried create is recognised (no default).
    id: uuid('id').primaryKey(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id),
    fromMemberId: uuid('from_member_id')
      .notNull()
      .references(() => groupMembers.id),
    toMemberId: uuid('to_member_id')
      .notNull()
      .references(() => groupMembers.id),
    amountCentavos: bigint('amount_centavos', { mode: 'number' }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('PHP'),
    status: paymentStatus('status').notNull(),
    referenceNo: text('reference_no'),
    proofPublicId: text('proof_public_id'),
    note: text('note'),
    reversalOfPaymentId: uuid('reversal_of_payment_id').references((): AnyPgColumn => payments.id),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => groupMembers.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => [
    index('payments_group_idx').on(t.groupId, t.createdAt),
    uniqueIndex('payments_reversal_uq')
      .on(t.reversalOfPaymentId)
      .where(sql`${t.reversalOfPaymentId} is not null`),
    check('payments_amount_positive', sql`${t.amountCentavos} > 0`),
    check('payments_distinct_members', sql`${t.fromMemberId} <> ${t.toMemberId}`),
  ],
);
