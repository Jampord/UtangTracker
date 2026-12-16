import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFileSender, getEmailSender } from './send';

describe('createFileSender', () => {
  it('writes the latest message per recipient', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'mail-'));
    const send = createFileSender(dir);
    await send({ to: 'Ana@Test.local', subject: 's', text: 'one', html: '' });
    await send({ to: 'ana@test.local', subject: 's', text: 'two', html: '' });
    const saved = JSON.parse(await readFile(join(dir, 'ana@test.local.json'), 'utf8'));
    expect(saved.text).toBe('two');
  });

  it('creates the directory when missing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mail-'));
    const dir = join(root, 'nested', 'inbox');
    await createFileSender(dir)({ to: 'a@b.c', subject: 's', text: 't', html: '' });
    const saved = JSON.parse(await readFile(join(dir, 'a@b.c.json'), 'utf8'));
    expect(saved.subject).toBe('s');
  });
});

describe('createFileSender path safety', () => {
  it.each(['../x@y.z', 'a/b@c.d', 'a\\b@c.d'])('rejects %s and writes nothing', async (to) => {
    const root = await mkdtemp(join(tmpdir(), 'mail-'));
    const dir = join(root, 'inbox');
    await expect(createFileSender(dir)({ to, subject: 's', text: 't', html: '' })).rejects.toThrow('Invalid recipient');
    expect(await readdir(root)).toEqual([]);
  });
});

describe('getEmailSender', () => {
  it('refuses the file driver in Vercel production', () => {
    expect(() => getEmailSender({ driver: 'file', mailDir: '.e2e-mail', vercelEnv: 'production' }))
      .toThrow('File email driver is not allowed in production');
  });

  it('allows the file driver outside production', () => {
    expect(typeof getEmailSender({ driver: 'file', mailDir: '.e2e-mail', vercelEnv: 'preview' })).toBe('function');
  });

  it('requires an API key and from address for resend', () => {
    expect(() => getEmailSender({ driver: 'resend', mailDir: 'x', from: 'a@b.c' })).toThrow('RESEND_API_KEY');
    expect(() => getEmailSender({ driver: 'resend', mailDir: 'x', resendApiKey: 'k' })).toThrow('from');
  });

  it('returns a sender for a configured resend driver', () => {
    expect(typeof getEmailSender({ driver: 'resend', mailDir: 'x', resendApiKey: 'k', from: 'a@b.c' })).toBe('function');
  });
});
