import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFileReceiptStore, getReceiptStore, prepareReceipt } from './store';

const webp = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 1, 2]);
const GROUP = '11111111-1111-4111-8111-111111111111';
const PAYMENT = '22222222-2222-4222-8222-222222222222';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'receipts-'));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe('file receipt store', () => {
  it('puts then gets the same bytes with the sniffed type', async () => {
    const store = createFileReceiptStore(dir);
    const id = await store.put({ groupId: GROUP, paymentId: PAYMENT, bytes: webp });
    expect(await store.get(id)).toEqual({ bytes: webp, contentType: 'image/webp' });
    const id2 = await store.put({ groupId: GROUP, paymentId: PAYMENT, bytes: jpeg });
    expect((await store.get(id2))?.contentType).toBe('image/jpeg');
  });

  it('returns null for unknown ids', async () => {
    expect(await createFileReceiptStore(dir).get(`receipts/${GROUP}/${PAYMENT}`)).toBeNull();
  });

  it('rejects ids that could escape the directory', async () => {
    const store = createFileReceiptStore(dir);
    for (const id of ['../x', 'receipts/../../x', '..\\x', '/etc/passwd', 'a/b/c/d', 'C:\\x']) {
      expect(await store.get(id)).toBeNull();
    }
    await expect(store.put({ groupId: '../x', paymentId: PAYMENT, bytes: webp })).rejects.toThrow();
    await expect(store.put({ groupId: GROUP, paymentId: 'a/b', bytes: webp })).rejects.toThrow();
  });

  it('treats stored bytes that are not an image as not found', async () => {
    const store = createFileReceiptStore(dir);
    const id = await store.put({ groupId: GROUP, paymentId: PAYMENT, bytes: Buffer.from('hello world') });
    expect(await store.get(id)).toBeNull();
  });
});

describe('getReceiptStore', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', 'postgres://x');
    vi.stubEnv('BETTER_AUTH_SECRET', 'x'.repeat(32));
    vi.stubEnv('BETTER_AUTH_URL', 'https://mua.example.com');
    vi.stubEnv('EMAIL_DRIVER', 'file');
    vi.stubEnv('VERCEL_ENV', '');
  });

  it('is null when RECEIPT_STORE is unset', () => {
    vi.stubEnv('RECEIPT_STORE', '');
    expect(getReceiptStore()).toBeNull();
  });

  it('refuses the file driver in production', () => {
    vi.stubEnv('RECEIPT_STORE', 'file');
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(() => getReceiptStore()).toThrow('File receipt store is not allowed in production');
  });
});

describe('prepareReceipt', () => {
  it('returns null without a file', async () => {
    expect(await prepareReceipt(null)).toBeNull();
  });
  it('rejects a file over the limit', async () => {
    await expect(prepareReceipt(new File([new Uint8Array(1_000_001)], 'r.webp'))).rejects.toThrow(
      'That image is too big. Try a screenshot instead of a photo.',
    );
  });
  it('rejects non-images', async () => {
    await expect(prepareReceipt(new File(['hello world'], 'r.txt'))).rejects.toThrow(
      'Use a screenshot or photo (JPEG or WebP).',
    );
  });
  it('returns the bytes of a valid image', async () => {
    expect(await prepareReceipt(new File([webp], 'r.webp'))).toEqual(webp);
  });
});
