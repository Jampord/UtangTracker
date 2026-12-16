import { beforeEach, describe, expect, it, vi } from 'vitest';
import { session, user, verification } from '@/db/schema';
import type { Db } from '@/db/types';
import type { EmailMessage } from '@/lib/email/types';
import { createTestDb } from '../../../tests/helpers/test-db';
import { type Auth, createAuth } from './create-auth';

let db: Db;
let sent: EmailMessage[];
let auth: Auth;

beforeEach(async () => {
  db = await createTestDb();
  sent = [];
  auth = createAuth({
    db,
    sendEmail: async (m) => {
      sent.push(m);
    },
    baseURL: 'http://localhost:3000',
    secret: 'test-secret-that-is-at-least-32-chars',
  });
});

async function codeFor(email: string) {
  await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' } });
  await vi.waitFor(() => expect(sent.length).toBeGreaterThan(0));
  return sent.at(-1)!.text.match(/\b(\d{6})\b/)![1];
}

describe('createAuth', () => {
  it('signs in a new user with the emailed code', async () => {
    const otp = await codeFor('ana@test.local');
    const res = await auth.api.signInEmailOTP({ body: { email: 'ana@test.local', otp } });
    expect(res.user.email).toBe('ana@test.local');
  });

  it('creates a 60-day session', async () => {
    const otp = await codeFor('ana@test.local');
    await auth.api.signInEmailOTP({ body: { email: 'ana@test.local', otp } });
    const [s] = await db.select().from(session);
    const days = (s.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(59.9);
    expect(days).toBeLessThanOrEqual(60);
  });

  it('rejects a wrong code', async () => {
    await codeFor('ana@test.local');
    await expect(
      auth.api.signInEmailOTP({ body: { email: 'ana@test.local', otp: '000000' } }),
    ).rejects.toThrow();
  });

  it('logs and swallows email send failures', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const failing = createAuth({
        db,
        sendEmail: async () => {
          throw new Error('resend down');
        },
        baseURL: 'http://localhost:3000',
        secret: 'test-secret-that-is-at-least-32-chars',
      });
      await expect(
        failing.api.sendVerificationOTP({ body: { email: 'ana@test.local', type: 'sign-in' } }),
      ).resolves.toBeDefined();
      await vi.waitFor(() => expect(spy).toHaveBeenCalledWith('sign-in email failed', expect.any(Error)));
    } finally {
      spy.mockRestore();
    }
  });

  it('keeps rate limiting on unless explicitly disabled', async () => {
    const base = { db, sendEmail: async () => {}, baseURL: 'http://localhost:3000', secret: 'test-secret-that-is-at-least-32-chars' };
    expect((await createAuth(base).$context).rateLimit.enabled).toBe(true);
    expect((await createAuth({ ...base, rateLimitEnabled: false }).$context).rateLimit.enabled).toBe(false);
  });

  it('stores the code hashed', async () => {
    const otp = await codeFor('ana@test.local');
    const rows = await db.select().from(verification);
    expect(rows.some((r) => r.value.includes(otp))).toBe(false);
  });

  describe('display name validation', () => {
    async function signedIn() {
      const otp = await codeFor('ana@test.local');
      const res = await auth.api.signInEmailOTP({ body: { email: 'ana@test.local', otp }, returnHeaders: true });
      const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
      return new Headers({ cookie });
    }

    it('normalizes a valid name', async () => {
      const headers = await signedIn();
      await auth.api.updateUser({ headers, body: { name: '  Ana   Cruz ' } });
      const [u] = await db.select().from(user);
      expect(u.name).toBe('Ana Cruz');
    });

    it('rejects empty and over-long names', async () => {
      const headers = await signedIn();
      await expect(auth.api.updateUser({ headers, body: { name: '   ' } })).rejects.toThrow('Enter a name.');
      await expect(auth.api.updateUser({ headers, body: { name: 'a'.repeat(41) } })).rejects.toThrow(
        'Use 40 characters or fewer.',
      );
    });
  });
});
