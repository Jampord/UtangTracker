import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const MAIL_DIR = path.resolve('.e2e-mail');

export function uniqueEmail(name: string): string {
  return `${name}-${randomUUID()}@test.local`;
}

export async function readSignInEmail(email: string): Promise<{ otp: string; link: string }> {
  const file = path.join(MAIL_DIR, `${email.trim().toLowerCase()}.json`);
  const deadline = Date.now() + 30_000;
  for (;;) {
    try {
      const { text } = JSON.parse(await readFile(file, 'utf8')) as { text: string };
      const otp = text.match(/\b(\d{6})\b/)?.[1];
      const link = text.match(/https?:\/\/\S+\/verify#\S+/)?.[0];
      if (otp && link) return { otp, link };
    } catch {
      // file not written yet, or mid-write
    }
    if (Date.now() > deadline) throw new Error(`No sign-in email for ${email} within 30s`);
    await new Promise((r) => setTimeout(r, 200));
  }
}
