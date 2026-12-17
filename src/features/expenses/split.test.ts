import { expect, it } from 'vitest';
import { checkExactSplits, splitEqually } from './split';

it('gives leftover centavos to the first members in join order', () =>
  expect(splitEqually(10000, ['a', 'b', 'c'])).toEqual([
    { memberId: 'a', amountCentavos: 3334 },
    { memberId: 'b', amountCentavos: 3333 },
    { memberId: 'c', amountCentavos: 3333 },
  ]));
it('splits evenly when it divides', () =>
  expect(splitEqually(10000, ['a', 'b']).map((s) => s.amountCentavos)).toEqual([5000, 5000]));
it('always sums to the total', () => {
  for (const total of [1, 7, 99, 100001]) {
    for (const n of [1, 2, 3, 7, 12]) {
      const ids = Array.from({ length: n }, (_, i) => `m${i}`);
      expect(splitEqually(total, ids).reduce((s, x) => s + x.amountCentavos, 0)).toBe(total);
    }
  }
});
it('accepts exact amounts that add up', () =>
  expect(checkExactSplits(100000, [{ memberId: 'a', amountCentavos: 60000 }, { memberId: 'b', amountCentavos: 40000 }])).toBeNull());
it('says how far off exact amounts are', () =>
  expect(checkExactSplits(100000, [{ memberId: 'a', amountCentavos: 90000 }])).toBe(
    'The amounts add up to ₱900.00, but the total is ₱1,000.00.',
  ));
it('needs at least one amount', () =>
  expect(checkExactSplits(100000, [])).toBe("Enter at least one person's amount."));
