import { describe, expect, it } from 'vitest';
import { formatDate, formatRelative, formatShortDate, isIsoDate, todayInManila } from './dates';

it('today in Manila crosses midnight before UTC does', () =>
  expect(todayInManila(new Date('2026-12-16T17:30:00Z'))).toBe('2026-12-17'));
it('formats a date', () => expect(formatDate('2026-12-16')).toBe('Dec 16, 2026'));
it('recognizes real ISO dates only', () => {
  expect(isIsoDate('2026-12-16')).toBe(true);
  expect(isIsoDate('2026-02-30')).toBe(false);
  expect(isIsoDate('2026-1-5')).toBe(false);
});
describe('formatRelative', () => {
  const now = new Date('2026-12-16T10:00:00Z');
  it.each([
    [30_000, 'just now'], [60_000, '1 minute ago'], [120_000, '2 minutes ago'],
    [3_600_000, '1 hour ago'], [7_200_000, '2 hours ago'],
  ])('%i ms ago → %s', (ms, text) => expect(formatRelative(new Date(now.getTime() - ms), now)).toBe(text));
  it('falls back to the date after a day', () =>
    expect(formatRelative(new Date('2026-12-14T10:00:00Z'), now)).toBe('Dec 14, 2026'));
});

describe('formatShortDate', () => {
  it('omits the year in the current year', () => expect(formatShortDate('2026-12-10', '2026-12-18')).toBe('Dec 10'));
  it('keeps the year in another year', () =>
    expect(formatShortDate('2025-12-10', '2026-12-18')).toBe('Dec 10, 2025'));
});
