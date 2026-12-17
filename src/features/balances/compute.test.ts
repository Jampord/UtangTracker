import { expect, it } from 'vitest';
import { debtsFromSplits, netPairs, summarizeFor } from './compute';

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
