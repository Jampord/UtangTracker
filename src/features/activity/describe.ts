import { formatDate, formatRelative } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { DuplicateMatch } from '@/features/expenses/service';
import type { ExpenseSnapshot, PaymentSnapshot } from './events';
import type { FeedItem } from './service';

const money = (e: Pick<ExpenseSnapshot, 'totalCentavos' | 'currency'>) =>
  formatMoney(e.totalCentavos, e.currency);
const paymentOf = (p: PaymentSnapshot) =>
  `${p.fromName}'s ${formatMoney(p.amountCentavos, p.currency)} payment`;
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
    case 'payment_recorded': {
      const { payment } = item.payload;
      const amount = formatMoney(payment.amountCentavos, payment.currency);
      return {
        text:
          actor === payment.fromName
            ? `${actor} recorded a ${amount} payment to ${payment.toName}`
            : `${actor} recorded a ${amount} payment from ${payment.fromName}`,
        details: [],
      };
    }
    case 'payment_confirmed':
      return { text: `${actor} confirmed ${paymentOf(item.payload.payment)}`, details: [] };
    case 'payment_rejected':
      return { text: `${actor} marked ${paymentOf(item.payload.payment)} as not received`, details: [] };
    case 'payment_undone':
      return { text: `${actor} undid ${paymentOf(item.payload.payment)}`, details: [] };
    case 'payment_cancelled': {
      const { payment } = item.payload;
      return {
        text: `${actor} cancelled a ${formatMoney(payment.amountCentavos, payment.currency)} payment to ${payment.toName}`,
        details: [],
      };
    }
    case 'share_disputed':
      return {
        text: `${actor} disputed their share of ${item.payload.description} (${formatMoney(item.payload.amountCentavos, item.payload.currency)})`,
        details: [`“${item.payload.reason}”`],
      };
    case 'dispute_withdrawn':
      return { text: `${actor} withdrew the dispute on ${item.payload.description}`, details: [] };
    case 'dispute_cleared':
      return {
        text: `${actor}'s edit cleared ${item.payload.name}'s dispute on ${item.payload.description}`,
        details: [],
      };
    case 'admin_assigned':
      return { text: `${item.payload.name} is now an admin`, details: [] };
  }
}

export function duplicateMessage(match: DuplicateMatch, now: Date): string {
  const who = match.isYou ? 'You' : match.creatorName;
  return `${who} logged ${money(match)} at ${match.description} ${formatRelative(match.createdAt, now)}. Same thing?`;
}
