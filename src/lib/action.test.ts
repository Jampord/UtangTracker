import { redirect } from 'next/navigation';
import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '@/lib/errors';
import { runAction } from './action';

describe('runAction', () => {
  it('returns data on success', async () =>
    expect(await runAction(async () => 1)).toEqual({ ok: true, data: 1 }));

  it('maps DomainError to its message', async () =>
    expect(
      await runAction(async () => {
        throw new DomainError('CONFLICT', 'Nope.');
      }),
    ).toEqual({ ok: false, error: 'Nope.' }));

  it('hides unexpected errors', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      await runAction(async () => {
        throw new Error('db down');
      }),
    ).toEqual({ ok: false, error: 'Something went wrong. Try again.' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('rethrows redirects', async () =>
    await expect(runAction(async () => redirect('/x'))).rejects.toThrow());
});
