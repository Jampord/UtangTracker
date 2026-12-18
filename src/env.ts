import { z } from 'zod';

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url().optional(),
    EMAIL_DRIVER: z.enum(['resend', 'file']).default('resend'),
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(1).optional(),
    E2E_MAIL_DIR: z.string().min(1).default('.e2e-mail'),
    AUTH_RATE_LIMIT: z.enum(['on', 'off']).optional(),
    RECEIPT_STORE: z.enum(['cloudinary', 'file']).optional(),
    RECEIPT_DIR: z.string().min(1).default('.e2e-receipts'),
    CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().min(1).optional(),
    VERCEL_ENV: z.string().optional(),
    VERCEL_BRANCH_URL: z.string().optional(),
    VERCEL_URL: z.string().optional(),
  })
  .refine(
    (e) => e.EMAIL_DRIVER !== 'resend' || (e.RESEND_API_KEY && e.EMAIL_FROM),
    { message: 'RESEND_API_KEY and EMAIL_FROM are required when EMAIL_DRIVER=resend' },
  )
  .refine(
    (e) =>
      e.RECEIPT_STORE !== 'cloudinary' ||
      (e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET),
    {
      message:
        'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are required when RECEIPT_STORE=cloudinary',
    },
  )
  .refine((e) => e.BETTER_AUTH_URL || e.VERCEL_ENV === 'preview', {
    message: 'BETTER_AUTH_URL is required (it is only optional on Vercel preview deployments)',
  })
  .refine((e) => !(e.AUTH_RATE_LIMIT === 'off' && e.VERCEL_ENV === 'production'), {
    message: 'AUTH_RATE_LIMIT=off is not allowed on a production deployment',
  });

export type Env = z.infer<typeof envSchema>;

// Blank lines copied from .env.example arrive as '' and count as unset.
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== ''));
  return envSchema.parse(cleaned);
}

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

export function getAppUrl(env: Env = getEnv()): string {
  if (env.VERCEL_ENV === 'preview') {
    const host = env.VERCEL_BRANCH_URL ?? env.VERCEL_URL;
    if (host) return `https://${host}`;
  }
  return env.BETTER_AUTH_URL!;
}
