import { formatShortDate } from '@/lib/dates';
import { formatMoneyShort } from '@/lib/money';
import type { OwedExpense } from './walk';

function forPart(expenses: OwedExpense[]): string {
  const [first, second] = expenses;
  if (!first) return '';
  if (!second) return ` for ${first.description}`;
  if (expenses.length === 2) return ` for ${first.description} and ${second.description}`;
  return ` for ${first.description}, ${second.description} and ${expenses.length - 2} more`;
}

function overduePart(expenses: OwedExpense[], todayIso: string): string {
  let earliest: OwedExpense | null = null;
  for (const e of expenses) {
    if (e.dueOn && e.dueOn < todayIso && (!earliest || e.dueOn < earliest.dueOn!)) earliest = e;
  }
  return earliest ? ` (${earliest.description} was due ${formatShortDate(earliest.dueOn!, todayIso)})` : '';
}

export function buildSingilMessage(input: {
  debtorName: string;
  groupName: string;
  amountCentavos: number;
  expenses: OwedExpense[];
  todayIso: string;
  link: string;
}): string {
  const { debtorName, groupName, amountCentavos, expenses, todayIso, link } = input;
  return (
    `Hi ${debtorName}! Singil lang 😅 You owe me ${formatMoneyShort(amountCentavos)}` +
    `${forPart(expenses)} in ${groupName}${overduePart(expenses, todayIso)}. Details: ${link}`
  );
}
