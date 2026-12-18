export type Debt = { from: string; to: string; amountCentavos: number; currency: string };
export type PairBalance = { debtor: string; creditor: string; amountCentavos: number; currency: string };
export type CountedPayment = {
  fromMemberId: string;
  toMemberId: string;
  amountCentavos: number;
  currency: string;
  isReversal: boolean;
};

export function debtsFromSplits(
  rows: Array<{ payerMemberId: string; memberId: string; amountCentavos: number; currency: string; disputed: boolean }>,
): Debt[] {
  return rows
    .filter((r) => !r.disputed && r.memberId !== r.payerMemberId && r.amountCentavos > 0)
    .map((r) => ({ from: r.memberId, to: r.payerMemberId, amountCentavos: r.amountCentavos, currency: r.currency }));
}

export function debtsFromPayments(rows: CountedPayment[]): Debt[] {
  return rows.map((r) => ({
    from: r.isReversal ? r.fromMemberId : r.toMemberId,
    to: r.isReversal ? r.toMemberId : r.fromMemberId,
    amountCentavos: r.amountCentavos,
    currency: r.currency,
  }));
}

export function netPairs(debts: Debt[]): PairBalance[] {
  // Key on the ordered pair; positive means the first id owes the second.
  const net = new Map<string, { a: string; b: string; currency: string; amount: number }>();
  for (const d of debts) {
    const [a, b] = d.from < d.to ? [d.from, d.to] : [d.to, d.from];
    const key = JSON.stringify([a, b, d.currency]);
    const entry = net.get(key) ?? { a, b, currency: d.currency, amount: 0 };
    entry.amount += d.from === a ? d.amountCentavos : -d.amountCentavos;
    net.set(key, entry);
  }
  const pairs: PairBalance[] = [];
  for (const { a, b, currency, amount } of net.values()) {
    if (amount > 0) pairs.push({ debtor: a, creditor: b, amountCentavos: amount, currency });
    else if (amount < 0) pairs.push({ debtor: b, creditor: a, amountCentavos: -amount, currency });
  }
  return pairs.sort(
    (x, y) =>
      y.amountCentavos - x.amountCentavos ||
      x.debtor.localeCompare(y.debtor) ||
      x.creditor.localeCompare(y.creditor),
  );
}

export function summarizeFor(memberId: string, pairs: PairBalance[]): { owes: PairBalance[]; owed: PairBalance[] } {
  return {
    owes: pairs.filter((p) => p.debtor === memberId),
    owed: pairs.filter((p) => p.creditor === memberId),
  };
}

export function payableCentavos(
  pairs: PairBalance[],
  fromMemberId: string,
  toMemberId: string,
  currency: string,
  pendingCentavos: number,
): number {
  const owed =
    pairs.find((p) => p.debtor === fromMemberId && p.creditor === toMemberId && p.currency === currency)
      ?.amountCentavos ?? 0;
  return Math.max(0, owed - pendingCentavos);
}
