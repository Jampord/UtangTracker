const UNIQUE_VIOLATION = '23505';

function hasCode(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === UNIQUE_VIOLATION;
}

export function isUniqueViolation(err: unknown): boolean {
  if (hasCode(err)) return true;
  return typeof err === 'object' && err !== null && hasCode((err as { cause?: unknown }).cause);
}

export function isUniqueViolationOn(err: unknown, constraint: string): boolean {
  if (!isUniqueViolation(err)) return false;
  const e = err as { constraint?: unknown; constraint_name?: unknown; cause?: { constraint?: unknown; constraint_name?: unknown } };
  return [e.constraint, e.constraint_name, e.cause?.constraint, e.cause?.constraint_name].includes(constraint);
}
