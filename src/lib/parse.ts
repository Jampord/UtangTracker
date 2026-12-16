import type { z } from 'zod';
import { DomainError } from '@/lib/errors';

export function parseOrInvalid<T>(schema: z.ZodType<T, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new DomainError('INVALID', result.error.issues[0].message);
  return result.data;
}
