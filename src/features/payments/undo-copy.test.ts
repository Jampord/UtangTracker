import { describe, expect, it } from 'vitest';
import type { PaymentDetail } from './service';
import { undoPrompt } from './undo-copy';

const payment = {
  from: { id: 'ben', name: 'Ben' },
  to: { id: 'ana', name: 'Ana' },
  amountCentavos: 15000,
  currency: 'PHP',
} as PaymentDetail;

describe('undoPrompt', () => {
  it('tells the recipient the payer will owe them', () => {
    expect(undoPrompt(payment, 'ana')).toBe('Undo this payment? Ben will owe you ₱150.00 again.');
  });
  it('tells the payer, undoing for a placeholder, what they will owe', () => {
    expect(undoPrompt(payment, 'ben')).toBe('Undo this payment? You will owe Ana ₱150.00 again.');
  });
});
