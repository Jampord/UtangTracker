import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { waitUntil } from '@vercel/functions';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { emailOTP } from 'better-auth/plugins';
import * as authSchema from '@/db/schema/auth';
import type { Db } from '@/db/types';
import { buildSignInEmail } from '@/lib/email/sign-in-email';
import type { SendEmail } from '@/lib/email/types';
import { displayNameSchema } from '@/lib/validation';

export function createAuth(opts: {
  db: Db;
  sendEmail: SendEmail;
  baseURL: string;
  secret: string;
  /** Defaults to on. Only e2e turns it off. */
  rateLimitEnabled?: boolean;
}) {
  const { db, sendEmail, baseURL, secret, rateLimitEnabled = true } = opts;
  return betterAuth({
    appName: 'May Utang Ako?',
    baseURL,
    secret,
    database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
    rateLimit: { enabled: rateLimitEnabled },
    databaseHooks: {
      user: {
        update: {
          async before(user) {
            if (user.name === undefined) return;
            const parsed = displayNameSchema.safeParse(user.name);
            if (!parsed.success) {
              throw new APIError('BAD_REQUEST', { message: parsed.error.issues[0].message });
            }
            return { data: { ...user, name: parsed.data } };
          },
        },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in') return;
          waitUntil(
            sendEmail(buildSignInEmail({ email, otp, appUrl: baseURL })).catch((err) => {
              console.error('sign-in email failed', err);
            }),
          );
        },
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
