import { describe, expect, it } from 'vitest';
import { paymentInputSchema, type PaymentInput } from './input';

const base: PaymentInput = { id: 'p', fromMemberId: 'a', toMemberId: 'b', amount: '40', referenceNo: '', note: '' };

function firstError(data: Partial<PaymentInput>): string | undefined {
  return paymentInputSchema.safeParse({ ...base, ...data }).error?.issues[0].message;
}

describe('paymentInputSchema', () => {
  it('keeps the amount as typed', () => expect(paymentInputSchema.parse({ ...base, amount: '1,250.5' }).amount).toBe('1,250.5'));
  it('reuses the amount messages', () => {
    expect(firstError({ amount: 'abc' })).toBe('Enter an amount, like 1,250.50.');
    expect(firstError({ amount: '0' })).toBe('Amount must be more than ₱0.');
  });
  it('turns a blank reference into null', () =>
    expect(paymentInputSchema.parse({ ...base, referenceNo: '  ' }).referenceNo).toBeNull());
  it('trims the reference', () =>
    expect(paymentInputSchema.parse({ ...base, referenceNo: ' 123 ' }).referenceNo).toBe('123'));
  it('limits the reference', () => {
    expect(firstError({ referenceNo: 'x'.repeat(41) })).toBe('Use 40 characters or fewer.');
    expect(firstError({ referenceNo: 'x'.repeat(40) })).toBeUndefined();
  });
  it('collapses spaces in the note', () =>
    expect(paymentInputSchema.parse({ ...base, note: '  gcash   sent  ' }).note).toBe('gcash sent'));
  it('turns a blank note into null', () => expect(paymentInputSchema.parse({ ...base, note: ' \n ' }).note).toBeNull());
  it('limits the note', () => expect(firstError({ note: 'x'.repeat(141) })).toBe('Use 140 characters or fewer.'));
});
