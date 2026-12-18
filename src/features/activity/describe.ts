import { formatDate, formatRelative } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { DuplicateMatch } from '@/features/expenses/service';
import type { ExpenseSnapshot } from './events';
import type { FeedItem } from './service';

const money = (e: Pick<ExpenseSnapshot, 'totalCentavos' | 'currency'>) =>
  formatMoney(e.totalCentavos, e.currency);
const due = (d: string | null) => (d ? formatDate(d) : 'none');

function changes(before: ExpenseSnapshot, after: ExpenseSnapshot): string[] {
  const out: string[] = [];
  if (before.description !== after.description)
    out.push(`Description: ${before.description} → ${after.description}`);
  if (before.totalCentavos !== after.totalCentavos || before.currency !== after.currency) {
    out.push(`Amount: ${money(before)} → ${money(after)}`);
  }
  if (before.payerName !== after.payerName) out.push(`Paid by: ${before.payerName} → ${after.payerName}`);
  if (JSON.stringify(before.splits) !== JSON.stringify(after.splits)) out.push('Split changed');
  if (before.occurredOn !== after.occurredOn) {
    out.push(`Date: ${formatDate(before.occurredOn)} → ${formatDate(after.occurredOn)}`);
  }
  if (before.dueOn !== after.dueOn) out.push(`Due date: ${due(before.dueOn)} → ${due(after.dueOn)}`);
  return out;
}

export function describeEvent(item: FeedItem): {
  text: string;
  details: string[];
} {
  const actor = item.actorName;
  switch (item.type) {
    case 'group_created':
      return { text: `${actor} created the group`, details: [] };
    case 'group_renamed':
      return {
        text: `${actor} renamed the group to ${item.payload.after}`,
        details: [],
      };
    case 'invite_regenerated':
      return { text: `${actor} made a new invite link`, details: [] };
    case 'member_added':
      return { text: `${actor} added ${item.payload.name}`, details: [] };
    case 'member_claimed':
      return { text: `${actor} joined as ${item.payload.name}`, details: [] };
    case 'member_joined':
      return { text: `${actor} joined the group`, details: [] };
    case 'member_unlinked':
      return { text: `${actor} unlinked ${item.payload.name}`, details: [] };
    case 'member_left':
      return {
        text: `${actor} left the group`,
        details: item.payload.newAdminName ? [`${item.payload.newAdminName} is now an admin`] : [],
      };
    case 'member_removed':
      return { text: `${actor} removed ${item.payload.name}`, details: [] };
    case 'expense_created':
      return {
        text: `${actor} added ${item.payload.expense.description} (${money(item.payload.expense)})`,
        details: [],
      };
    case 'expense_deleted':
      return {
        text: `${actor} deleted ${item.payload.expense.description} (${money(item.payload.expense)})`,
        details: [],
      };
    case 'expense_updated':
      return {
        text: `${actor} edited ${item.payload.after.description}`,
        details: changes(item.payload.before, item.payload.after),
      };
    // Placeholder copy; Task 10 writes the real text.
    case 'payment_recorded':
    case 'payment_confirmed':
    case 'payment_rejected':
    case 'payment_cancelled':
    case 'payment_undone':
    case 'share_disputed':
    case 'dispute_withdrawn':
    case 'dispute_cleared':
    case 'admin_assigned':
      return { text: '', details: [] };
  }
}

export function duplicateMessage(match: DuplicateMatch, now: Date): string {
  const who = match.isYou ? 'You' : match.creatorName;
  return `${who} logged ${money(match)} at ${match.description} ${formatRelative(match.createdAt, now)}. Same thing?`;
}
