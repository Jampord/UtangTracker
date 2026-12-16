import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
  it.each([
    ['/groups/abc', '/groups/abc'],
    ['/join/t?x=1', '/join/t?x=1'],
    ['//evil.com', '/'],
    ['/\\evil.com', '/'],
    ['https://evil.com', '/'],
    [null, '/'],
    [undefined, '/'],
    ['', '/'],
  ])('safeNextPath(%s) → %s', (input, expected) =>
    expect(safeNextPath(input)).toBe(expected),
  );
});
