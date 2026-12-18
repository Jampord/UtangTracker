import { describe, expect, it } from 'vitest';
import { sinceLastEven, type PairEntry } from './walk';

const t = (n: number) => new Date(2026, 11, n);
const share = (id: string, n: number, debtor: string, creditor: string, amountCentavos: number): PairEntry => ({
  kind: 'share', id, at: t(n), debtor, creditor, amountCentavos, expenseId: `e-${id}`, description: `D-${id}`, dueOn: null,
});
const pay = (id: string, n: number, from: string, to: string, amountCentavos: number, reversalOf: string | null = null): PairEntry => ({
  kind: 'payment', id, at: t(n), from, to, amountCentavos, reversalOf,
});
const ids = (r: { expenses: { expenseId: string }[] }) => r.expenses.map((e) => e.expenseId);

describe('sinceLastEven', () => {
  it('lists every share when never even', () => {
    const r = sinceLastEven([share('1', 1, 'a', 'b', 300), share('2', 2, 'a', 'b', 500)], 'a', 'b');
    expect(r.balanceCentavos).toBe(800);
    expect(ids(r)).toEqual(['e-2', 'e-1']);
  });
  it('names only expenses after the last even point', () => {
    const r = sinceLastEven([share('1', 1, 'a', 'b', 300), pay('p', 2, 'a', 'b', 300), share('3', 3, 'a', 'b', 500)], 'a', 'b');
    expect(r.balanceCentavos).toBe(500);
    expect(ids(r)).toEqual(['e-3']);
  });
  it('a partial payment keeps the expense', () => {
    const r = sinceLastEven([share('1', 1, 'a', 'b', 300), pay('p', 2, 'a', 'b', 100)], 'a', 'b');
    expect(r.balanceCentavos).toBe(200);
    expect(ids(r)).toEqual(['e-1']);
  });
  it('an undone payment brings expenses back', () => {
    const r = sinceLastEven(
      [share('1', 1, 'a', 'b', 300), pay('p1', 2, 'a', 'b', 300), pay('r1', 3, 'b', 'a', 300, 'p1')],
      'a', 'b',
    );
    expect(r.balanceCentavos).toBe(300);
    expect(ids(r)).toEqual(['e-1']);
  });
  it('debt from the other side resets', () => {
    const r = sinceLastEven(
      [share('1', 1, 'a', 'b', 300), share('2', 2, 'b', 'a', 300), share('3', 3, 'a', 'b', 100)],
      'a', 'b',
    );
    expect(r.balanceCentavos).toBe(100);
    expect(ids(r)).toEqual(['e-3']);
  });
  it('a balance with no shares names nothing', () => {
    const r = sinceLastEven([pay('p', 1, 'b', 'a', 200)], 'a', 'b');
    expect(r.balanceCentavos).toBe(200);
    expect(r.expenses).toEqual([]);
  });
  it('even again means nothing owed', () => {
    const r = sinceLastEven([share('1', 1, 'a', 'b', 300), pay('p', 2, 'a', 'b', 300)], 'a', 'b');
    expect(r.balanceCentavos).toBe(0);
    expect(r.expenses).toEqual([]);
  });
});
