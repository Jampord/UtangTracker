import { describe, expect, it } from 'vitest';
import { getAppUrl, parseEnv } from '@/env';

const base = {
  DATABASE_URL: 'postgres://x',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'https://mua.example.com',
  EMAIL_DRIVER: 'file',
};

describe('parseEnv', () => {
  it('treats empty strings as unset', () => {
    const env = parseEnv({ ...base, RESEND_API_KEY: '', EMAIL_FROM: '', E2E_MAIL_DIR: '' });
    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.E2E_MAIL_DIR).toBe('.e2e-mail');
  });

  it('requires BETTER_AUTH_URL outside preview', () => {
    expect(() => parseEnv({ ...base, BETTER_AUTH_URL: '' })).toThrow();
    expect(() => parseEnv({ ...base, BETTER_AUTH_URL: '', VERCEL_ENV: 'preview' })).not.toThrow();
  });

  it('refuses AUTH_RATE_LIMIT=off on a production deployment', () => {
    expect(() => parseEnv({ ...base, AUTH_RATE_LIMIT: 'off', VERCEL_ENV: 'production' })).toThrow(
      /AUTH_RATE_LIMIT/,
    );
    expect(parseEnv({ ...base, AUTH_RATE_LIMIT: 'off', VERCEL_ENV: 'preview' }).AUTH_RATE_LIMIT).toBe('off');
    expect(parseEnv({ ...base, AUTH_RATE_LIMIT: 'off' }).AUTH_RATE_LIMIT).toBe('off');
  });
});

describe('receipt env', () => {
  it('parses with RECEIPT_STORE unset', () => {
    const env = parseEnv(base);
    expect(env.RECEIPT_STORE).toBeUndefined();
    expect(env.RECEIPT_DIR).toBe('.e2e-receipts');
  });

  it('requires the Cloudinary keys when RECEIPT_STORE=cloudinary', () => {
    expect(() => parseEnv({ ...base, RECEIPT_STORE: 'cloudinary' })).toThrow(
      /CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are required when RECEIPT_STORE=cloudinary/,
    );
    expect(
      parseEnv({
        ...base,
        RECEIPT_STORE: 'cloudinary',
        CLOUDINARY_CLOUD_NAME: 'c',
        CLOUDINARY_API_KEY: 'k',
        CLOUDINARY_API_SECRET: 's',
      }).RECEIPT_STORE,
    ).toBe('cloudinary');
  });
});

describe('getAppUrl', () => {
  it('uses BETTER_AUTH_URL by default', () => {
    expect(getAppUrl(parseEnv(base))).toBe('https://mua.example.com');
    expect(getAppUrl(parseEnv({ ...base, VERCEL_ENV: 'production', VERCEL_URL: 'abc.vercel.app' }))).toBe(
      'https://mua.example.com',
    );
  });

  it('uses the branch url on a preview deployment', () => {
    const env = parseEnv({ ...base, VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'b.vercel.app', VERCEL_URL: 'u.vercel.app' });
    expect(getAppUrl(env)).toBe('https://b.vercel.app');
  });

  it('falls back to the deployment url, then BETTER_AUTH_URL', () => {
    expect(getAppUrl(parseEnv({ ...base, VERCEL_ENV: 'preview', VERCEL_URL: 'u.vercel.app' }))).toBe('https://u.vercel.app');
    expect(getAppUrl(parseEnv({ ...base, VERCEL_ENV: 'preview' }))).toBe('https://mua.example.com');
  });
});
