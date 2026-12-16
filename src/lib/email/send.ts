import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Resend } from 'resend';
import type { SendEmail } from './types';

export function createFileSender(dir: string): SendEmail {
  return async (message) => {
    const name = message.to.toLowerCase();
    if (/[/\\]|\.\./.test(name)) throw new Error('Invalid recipient for file email driver');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${name}.json`), JSON.stringify(message, null, 2), 'utf8');
  };
}

export function createResendSender(opts: { apiKey: string; from: string }): SendEmail {
  const resend = new Resend(opts.apiKey);
  return async ({ to, subject, text, html }) => {
    const { error } = await resend.emails.send({ from: opts.from, to, subject, text, html });
    if (error) throw new Error(`Failed to send email: ${error.message}`);
  };
}

export function getEmailSender(config: {
  driver: 'resend' | 'file';
  resendApiKey?: string;
  from?: string;
  mailDir: string;
  vercelEnv?: string;
}): SendEmail {
  if (config.driver === 'file') {
    if (config.vercelEnv === 'production') {
      throw new Error('File email driver is not allowed in production');
    }
    return createFileSender(config.mailDir);
  }
  if (!config.resendApiKey) throw new Error('RESEND_API_KEY is required for the resend email driver');
  if (!config.from) throw new Error('A from address is required for the resend email driver');
  return createResendSender({ apiKey: config.resendApiKey, from: config.from });
}
