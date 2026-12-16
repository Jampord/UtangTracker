const UNIQUE_VIOLATION = '23505';

function hasCode(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === UNIQUE_VIOLATION;
}

export function isUniqueViolation(err: unknown): boolean {
  if (hasCode(err)) return true;
  return typeof err === 'object' && err !== null && hasCode((err as { cause?: unknown }).cause);
}
