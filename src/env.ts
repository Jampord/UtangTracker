import { z } from 'zod';

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    EMAIL_DRIVER: z.enum(['resend', 'file']).default('resend'),
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(1).optional(),
    E2E_MAIL_DIR: z.string().min(1).default('.e2e-mail'),
  })
  .refine(
    (e) => e.EMAIL_DRIVER !== 'resend' || (e.RESEND_API_KEY && e.EMAIL_FROM),
    { message: 'RESEND_API_KEY and EMAIL_FROM are required when EMAIL_DRIVER=resend' },
  );

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= envSchema.parse(process.env);
  return cached;
}
