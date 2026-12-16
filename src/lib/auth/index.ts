import { db } from '@/db/client';
import { getAppUrl, getEnv } from '@/env';
import { getEmailSender } from '@/lib/email/send';
import { createAuth } from './create-auth';

const env = getEnv();

export const auth = createAuth({
  db,
  sendEmail: getEmailSender({
    driver: env.EMAIL_DRIVER,
    resendApiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    mailDir: env.E2E_MAIL_DIR,
    vercelEnv: process.env.VERCEL_ENV,
  }),
  baseURL: getAppUrl(env),
  secret: env.BETTER_AUTH_SECRET,
  rateLimitEnabled: env.AUTH_RATE_LIMIT !== 'off',
});
