import { describe, expect, it } from 'vitest';
import { expenseInputSchema, type ExpenseInput } from './input';

const base: ExpenseInput = {
  description: 'Samgyup',
  amount: '300',
  payerMemberId: 'a',
  mode: 'equal',
  participantIds: ['a', 'b'],
  exactAmounts: {},
  debtorMemberId: null,
  occurredOn: '2026-12-16',
  dueOn: null,
};

function firstError(data: Partial<ExpenseInput>): string | undefined {
  return expenseInputSchema.safeParse({ ...base, ...data }).error?.issues[0].message;
}

describe('expenseInputSchema', () => {
  it('normalizes the description', () =>
    expect(expenseInputSchema.parse({ ...base, description: '  Samgyup   night ' }).description).toBe('Samgyup night'));
  it('keeps the amount as typed', () => expect(expenseInputSchema.parse({ ...base, amount: '1,250.5' }).amount).toBe('1,250.5'));
  it('needs a description', () => expect(firstError({ description: '   ' })).toBe('Describe the expense.'));
  it('limits the description', () => expect(firstError({ description: 'x'.repeat(81) })).toBe('Use 80 characters or fewer.'));
  it('checks the amount', () => expect(firstError({ amount: '1.234' })).toBe('Enter an amount, like 1,250.50.'));
  it('needs someone to split with', () =>
    expect(firstError({ participantIds: [] })).toBe('Pick at least one person to split with.'));
  it('needs a debtor other than the payer', () => {
    expect(firstError({ mode: 'iou', debtorMemberId: null })).toBe('Pick someone other than the person who paid.');
    expect(firstError({ mode: 'iou', debtorMemberId: 'a' })).toBe('Pick someone other than the person who paid.');
  });
  it('checks exact amounts add up', () =>
    expect(firstError({ mode: 'exact', amount: '1000', exactAmounts: { a: '600', b: '300' } })).toBe(
      'The amounts add up to ₱900.00, but the total is ₱1,000.00.',
    ));
  it('checks each exact amount', () =>
    expect(firstError({ mode: 'exact', amount: '1000', exactAmounts: { a: '1.234', b: '' } })).toBe(
      'Enter an amount, like 1,250.50.',
    ));
  it('reports a bad total in exact mode instead of throwing', () =>
    expect(firstError({ mode: 'exact', amount: '1.234', exactAmounts: { a: '5' } })).toBe(
      'Enter an amount, like 1,250.50.',
    ));
  it('accepts exact amounts that add up, ignoring blanks', () =>
    expect(expenseInputSchema.safeParse({ ...base, mode: 'exact', amount: '1,000', exactAmounts: { a: '600', b: '400', c: '' } }).success).toBe(true));
  it('rejects a due date before the expense date', () =>
    expect(firstError({ dueOn: '2026-12-15' })).toBe("The due date can't be before the expense date."));
  it('rejects bad dates', () => {
    expect(firstError({ occurredOn: '2026-02-30' })).toBe('Pick a valid date.');
    expect(firstError({ dueOn: 'soon' })).toBe('Pick a valid date.');
  });
  it('treats an empty due date as none', () => expect(expenseInputSchema.parse({ ...base, dueOn: '' }).dueOn).toBeNull());
});
