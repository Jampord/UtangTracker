import { z } from 'zod';

export function normalizeName(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

const normalizedName = (max: number) =>
  z
    .string()
    .transform(normalizeName)
    .pipe(z.string().min(1).max(max));

export const displayNameSchema = normalizedName(40);
export const groupNameSchema = normalizedName(60);
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
