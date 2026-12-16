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
    ['/\t/evil.com', '/'],
    ['/\n/evil.com', '/'],
    ['/\r/evil.com', '/'],
    ['/%09/evil.com', '/%09/evil.com'],
    ['/a#frag', '/a#frag'],
    ['/.//evil.com', '/'],
    ['/a/..//evil.com', '/'],
    ['/.%2e//evil.com', '/'],
    ['/%2e%2e//evil.com', '/'],
  ])('safeNextPath(%s) → %s', (input, expected) =>
    expect(safeNextPath(input)).toBe(expected),
  );
});
