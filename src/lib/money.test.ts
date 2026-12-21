import { describe, expect, it } from 'vitest';
import { amountSchema, formatAmountInput, formatMoney, formatMoneyShort, parseAmount } from './money';

describe('parseAmount', () => {
  it.each([
    ['1250', 125000], ['1,250.50', 125050], ['₱ 1,250.5', 125050], [' 3200 ', 320000],
    ['0.01', 1], ['1,000,000', 100000000], ['0', 0],
  ])('%s → %i', (input, centavos) => expect(parseAmount(input)).toBe(centavos));
  it.each(['', 'abc', '1.234', '1,25', '12,34,567', '-5', '1.', '.5x'])('rejects %j', (input) =>
    expect(parseAmount(input)).toBeNull());
});

describe('amountSchema', () => {
  it('turns text into centavos', () => expect(amountSchema.parse('1,250.50')).toBe(125050));
  it('explains bad text', () =>
    expect(amountSchema.safeParse('1.234').error?.issues[0].message).toBe('Enter an amount, like 1,250.50.'));
  it('rejects zero', () =>
    expect(amountSchema.safeParse('0').error?.issues[0].message).toBe('Amount must be more than ₱0.'));
  it('rejects more than ten million', () =>
    expect(amountSchema.safeParse('10,000,000.01').error?.issues[0].message).toBe(
      "Amount can't be more than ₱10,000,000.",
    ));
});

describe('formatMoney', () => {
  it('always shows 2 decimals', () => expect(formatMoney(320000)).toBe('₱3,200.00'));
  it('shows centavos when there are any', () => expect(formatMoney(125050)).toBe('₱1,250.50'));
  it('formats one centavo', () => expect(formatMoney(1)).toBe('₱0.01'));
});

describe('formatAmountInput', () => {
  it('formats for an input field without the sign', () => expect(formatAmountInput(125000)).toBe('1,250.00'));
  it('formats one centavo', () => expect(formatAmountInput(1)).toBe('0.01'));
});

describe('formatMoneyShort', () => {
  it('drops .00', () => expect(formatMoneyShort(125000)).toBe('₱1,250'));
  it('keeps centavos when there are any', () => expect(formatMoneyShort(125050)).toBe('₱1,250.50'));
  it('formats one centavo', () => expect(formatMoneyShort(1)).toBe('₱0.01'));
});
