import { z } from 'zod';

export function normalizeName(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

const normalizedName = (max: number, empty: string) =>
  z
    .string()
    .transform(normalizeName)
    .pipe(z.string().min(1, empty).max(max, `Use ${max} characters or fewer.`));

export const displayNameSchema = normalizedName(40, 'Enter a name.');
export const groupNameSchema = normalizedName(60, 'Enter a group name.');
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.'));
