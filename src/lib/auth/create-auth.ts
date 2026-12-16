import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { waitUntil } from '@vercel/functions';
import { betterAuth } from 'better-auth';
import { emailOTP } from 'better-auth/plugins';
import * as authSchema from '@/db/schema/auth';
import type { Db } from '@/db/types';
import { buildSignInEmail } from '@/lib/email/sign-in-email';
import type { SendEmail } from '@/lib/email/types';

export function createAuth(opts: {
  db: Db;
  sendEmail: SendEmail;
  baseURL: string;
  secret: string;
}) {
  const { db, sendEmail, baseURL, secret } = opts;
  return betterAuth({
    appName: 'May Utang Ako?',
    baseURL,
    secret,
    database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 3,
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in') return;
          waitUntil(
            sendEmail(buildSignInEmail({ email, otp, appUrl: baseURL })).catch((err) => {
              console.error('sign-in email failed', err);
            }),
          );
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
