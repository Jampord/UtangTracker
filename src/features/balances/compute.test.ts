import { expect, it } from 'vitest';
import { debtsFromPayments, debtsFromSplits, netPairs, payableCentavos, summarizeFor } from './compute';
import type { CountedPayment, Debt } from './compute';

it('ignores the payer’s own share and disputed shares', () =>
  expect(debtsFromSplits([
    { payerMemberId: 'a', memberId: 'a', amountCentavos: 100, currency: 'PHP', disputed: false },
    { payerMemberId: 'a', memberId: 'b', amountCentavos: 100, currency: 'PHP', disputed: true },
    { payerMemberId: 'a', memberId: 'c', amountCentavos: 100, currency: 'PHP', disputed: false },
  ])).toEqual([{ from: 'c', to: 'a', amountCentavos: 100, currency: 'PHP' }]));
it('nets opposite debts between two people', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 500, currency: 'PHP' },
    { from: 'b', to: 'a', amountCentavos: 200, currency: 'PHP' },
  ])).toEqual([{ debtor: 'a', creditor: 'b', amountCentavos: 300, currency: 'PHP' }]));
it('drops pairs that cancel out', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 500, currency: 'PHP' },
    { from: 'b', to: 'a', amountCentavos: 500, currency: 'PHP' },
  ])).toEqual([]));
it('keeps currencies apart', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 500, currency: 'PHP' },
    { from: 'b', to: 'a', amountCentavos: 500, currency: 'USD' },
  ])).toHaveLength(2));
it('does not net across different pairs', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 100, currency: 'PHP' },
    { from: 'c', to: 'a', amountCentavos: 100, currency: 'PHP' },
  ])).toHaveLength(2));
it('sorts by amount, largest first', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 100, currency: 'PHP' },
    { from: 'c', to: 'b', amountCentavos: 300, currency: 'PHP' },
  ]).map((p) => p.debtor)).toEqual(['c', 'a']));
it('splits a member’s view into owes and owed', () => {
  const pairs = netPairs([
    { from: 'a', to: 'b', amountCentavos: 100, currency: 'PHP' },
    { from: 'c', to: 'a', amountCentavos: 300, currency: 'PHP' },
  ]);
  expect(summarizeFor('a', pairs)).toEqual({
    owes: [{ debtor: 'a', creditor: 'b', amountCentavos: 100, currency: 'PHP' }],
    owed: [{ debtor: 'c', creditor: 'a', amountCentavos: 300, currency: 'PHP' }],
  });
});

const owes50000: Debt[] = [{ from: 'a', to: 'b', amountCentavos: 50000, currency: 'PHP' }];
const payment = (over: Partial<CountedPayment> = {}): CountedPayment => ({
  fromMemberId: 'a',
  toMemberId: 'b',
  amountCentavos: 20000,
  currency: 'PHP',
  isReversal: false,
  ...over,
});
it('a payment reduces what the payer owes', () =>
  expect(netPairs([...owes50000, ...debtsFromPayments([payment()])])).toEqual([
    { debtor: 'a', creditor: 'b', amountCentavos: 30000, currency: 'PHP' },
  ]));
it('paying in full settles the pair', () =>
  expect(netPairs([...owes50000, ...debtsFromPayments([payment({ amountCentavos: 50000 })])])).toEqual([]));
it('a reversal restores the debt', () =>
  expect(netPairs([...owes50000, ...debtsFromPayments([payment(), payment({ isReversal: true })])])).toEqual([
    { debtor: 'a', creditor: 'b', amountCentavos: 50000, currency: 'PHP' },
  ]));
it('payments in another currency don’t mix', () =>
  expect(netPairs([...owes50000, ...debtsFromPayments([payment({ currency: 'USD' })])])).toEqual([
    { debtor: 'a', creditor: 'b', amountCentavos: 50000, currency: 'PHP' },
    { debtor: 'b', creditor: 'a', amountCentavos: 20000, currency: 'USD' },
  ]));
it('payable subtracts pending payments', () => {
  const pairs = netPairs(owes50000);
  expect(payableCentavos(pairs, 'a', 'b', 'PHP', 30000)).toBe(20000);
  expect(payableCentavos(pairs, 'a', 'b', 'PHP', 60000)).toBe(0);
  expect(payableCentavos(pairs, 'b', 'a', 'PHP', 0)).toBe(0);
});
