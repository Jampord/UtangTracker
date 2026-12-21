import { describe, expect, it } from 'vitest';
import { buildSingilMessage } from './message';
import type { OwedExpense } from './walk';

const ex = (description: string, dueOn: string | null = null): OwedExpense => ({
  expenseId: description, description, dueOn, at: new Date(2026, 11, 1),
});
const base = { debtorName: 'Ben', groupName: 'Barkada', amountCentavos: 30000, todayIso: '2026-12-18', link: 'https://x/g' };

describe('buildSingilMessage', () => {
  it('names one expense', () =>
    expect(buildSingilMessage({ ...base, expenses: [ex('Samgyup')] })).toBe(
      'Hi Ben! Singil lang 😅 You owe me ₱300 for Samgyup in Barkada. Details: https://x/g',
    ));
  it('names two', () =>
    expect(buildSingilMessage({ ...base, expenses: [ex('Grab'), ex('Samgyup')] })).toContain('for Grab and Samgyup in'));
  it('names two and counts the rest', () =>
    expect(buildSingilMessage({ ...base, expenses: [ex('Kape'), ex('Grab'), ex('A'), ex('B')] })).toContain(
      'for Kape, Grab and 2 more in',
    ));
  it('mentions an overdue expense', () =>
    expect(buildSingilMessage({ ...base, expenses: [ex('Samgyup', '2026-12-10')] })).toContain(
      'in Barkada (Samgyup was due Dec 10). Details:',
    ));
  it('skips an expense due today', () =>
    expect(buildSingilMessage({ ...base, expenses: [ex('Samgyup', '2026-12-18')] })).not.toContain('was due'));
  it('leaves out the for part with no expenses', () =>
    expect(buildSingilMessage({ ...base, amountCentavos: 20000, expenses: [] })).toBe(
      'Hi Ben! Singil lang 😅 You owe me ₱200 in Barkada. Details: https://x/g',
    ));
});
