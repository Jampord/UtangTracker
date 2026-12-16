import { formatMoney } from '@/lib/money';

export type SplitAmount = { memberId: string; amountCentavos: number };

export function splitEqually(totalCentavos: number, memberIdsInJoinOrder: string[]): SplitAmount[] {
  const n = memberIdsInJoinOrder.length;
  const base = Math.floor(totalCentavos / n);
  const leftover = totalCentavos - base * n;
  return memberIdsInJoinOrder.map((memberId, i) => ({
    memberId,
    amountCentavos: base + (i < leftover ? 1 : 0),
  }));
}

export function checkExactSplits(totalCentavos: number, amounts: SplitAmount[]): string | null {
  if (amounts.length === 0) return "Enter at least one person's amount.";
  const sum = amounts.reduce((s, a) => s + a.amountCentavos, 0);
  if (sum === totalCentavos) return null;
  return `The amounts add up to ${formatMoney(sum)}, but the total is ${formatMoney(totalCentavos)}.`;
}
