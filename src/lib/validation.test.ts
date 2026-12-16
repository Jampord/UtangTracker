import { describe, expect, it } from 'vitest';
import {
  displayNameSchema,
  emailSchema,
  groupNameSchema,
  normalizeName,
} from '@/lib/validation';

describe('normalizeName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeName('  Ben   Cruz ')).toBe('Ben Cruz');
  });
});
describe('displayNameSchema', () => {
  it('normalizes', () => expect(displayNameSchema.parse('  Ana ')).toBe('Ana'));
  it('rejects empty', () => expect(displayNameSchema.safeParse('   ').success).toBe(false));
  it('allows 40 chars, rejects 41', () => {
    expect(displayNameSchema.safeParse('a'.repeat(40)).success).toBe(true);
    expect(displayNameSchema.safeParse('a'.repeat(41)).success).toBe(false);
  });
});
describe('groupNameSchema', () => {
  it('allows 60 chars, rejects 61', () => {
    expect(groupNameSchema.safeParse('g'.repeat(60)).success).toBe(true);
    expect(groupNameSchema.safeParse('g'.repeat(61)).success).toBe(false);
  });
});
describe('emailSchema', () => {
  it('trims and lowercases', () => expect(emailSchema.parse(' Ben@Gmail.COM ')).toBe('ben@gmail.com'));
  it('rejects non-emails', () => expect(emailSchema.safeParse('ben').success).toBe(false));
});
