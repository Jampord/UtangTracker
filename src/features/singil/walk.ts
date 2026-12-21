export type PairEntry =
  | {
      kind: 'share';
      id: string;
      at: Date;
      debtor: string;
      creditor: string;
      amountCentavos: number;
      expenseId: string;
      description: string;
      dueOn: string | null;
    }
  | {
      kind: 'payment';
      id: string;
      at: Date;
      from: string;
      to: string;
      amountCentavos: number;
      reversalOf: string | null;
    };

export type OwedExpense = { expenseId: string; description: string; dueOn: string | null; at: Date };

/** Entries for one currency, disputed shares and deleted expenses already left out. */
export function sinceLastEven(
  entries: PairEntry[],
  debtor: string,
  creditor: string,
): { balanceCentavos: number; expenses: OwedExpense[] } {
  const undone = new Set<string>();
  for (const e of entries) {
    if (e.kind === 'payment' && e.reversalOf) undone.add(e.reversalOf);
  }
  const live = entries
    .filter((e) => !(e.kind === 'payment' && (e.reversalOf || undone.has(e.id))))
    .sort((x, y) => x.at.getTime() - y.at.getTime() || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));

  let running = 0;
  let lastEven = -1;
  live.forEach((e, i) => {
    if (e.kind === 'share') {
      if (e.debtor === debtor) running += e.amountCentavos;
      else if (e.debtor === creditor) running -= e.amountCentavos;
    } else if (e.from === debtor && e.to === creditor) running -= e.amountCentavos;
    else if (e.from === creditor && e.to === debtor) running += e.amountCentavos;
    if (running <= 0) lastEven = i;
  });

  const expenses: OwedExpense[] = [];
  for (const e of live.slice(lastEven + 1)) {
    if (e.kind === 'share' && e.debtor === debtor) {
      expenses.push({ expenseId: e.expenseId, description: e.description, dueOn: e.dueOn, at: e.at });
    }
  }
  return { balanceCentavos: running, expenses: expenses.reverse() };
}
