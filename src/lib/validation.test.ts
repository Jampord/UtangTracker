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
  it('uses plain English messages', () => {
    expect(displayNameSchema.safeParse('  ').error?.issues[0].message).toBe('Enter a name.');
    expect(displayNameSchema.safeParse('a'.repeat(41)).error?.issues[0].message).toBe(
      'Use 40 characters or fewer.',
    );
  });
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
describe('groupNameSchema messages', () => {
  it('uses plain English messages', () => {
    expect(groupNameSchema.safeParse('').error?.issues[0].message).toBe('Enter a group name.');
    expect(groupNameSchema.safeParse('g'.repeat(61)).error?.issues[0].message).toBe(
      'Use 60 characters or fewer.',
    );
  });
});
describe('emailSchema', () => {
  it('explains an invalid email', () =>
    expect(emailSchema.safeParse('ben').error?.issues[0].message).toBe('Enter a valid email address.'));
  it('trims and lowercases', () => expect(emailSchema.parse(' Ben@Gmail.COM ')).toBe('ben@gmail.com'));
  it('rejects non-emails', () => expect(emailSchema.safeParse('ben').success).toBe(false));
});
