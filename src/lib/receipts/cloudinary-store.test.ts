import { afterEach, describe, expect, it, vi } from 'vitest';

const upload_stream = vi.hoisted(() => vi.fn());
vi.mock('cloudinary', async (orig) => {
  const mod = await orig<typeof import('cloudinary')>();
  mod.v2.uploader.upload_stream = upload_stream;
  return mod;
});

import { createCloudinaryReceiptStore } from './store';

const GROUP = '11111111-1111-4111-8111-111111111111';
const PAYMENT = '22222222-2222-4222-8222-222222222222';
const webp = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
const store = () => createCloudinaryReceiptStore({ cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' });

afterEach(() => vi.unstubAllGlobals());

describe('cloudinary receipt store', () => {
  it('uploads privately into the group folder as webp', async () => {
    let options: Record<string, unknown> = {};
    upload_stream.mockImplementation((o, cb) => {
      options = o;
      return { end: () => cb(undefined, { public_id: `receipts/${GROUP}/${PAYMENT}` }) };
    });
    const id = await store().put({ groupId: GROUP, paymentId: PAYMENT, bytes: webp });
    expect(id).toBe(`receipts/${GROUP}/${PAYMENT}`);
    expect(options).toMatchObject({
      type: 'private',
      folder: `receipts/${GROUP}`,
      public_id: PAYMENT,
      format: 'webp',
    });
  });

  it('builds a signed private webp download url and returns the bytes', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(webp));
    vi.stubGlobal('fetch', fetchMock);
    for (const id of [`receipts/${GROUP}/${PAYMENT}`, PAYMENT]) {
      const res = await store().get(id);
      expect(res).toEqual({ bytes: webp, contentType: 'image/webp' });
      const url = new URL(fetchMock.mock.calls.at(-1)![0] as string);
      expect(url.hostname).toContain('cloudinary');
      expect(url.searchParams.get('type')).toBe('private');
      expect(url.searchParams.get('format')).toBe('webp');
      expect(url.searchParams.get('public_id')).toBe(id);
      expect(Number(url.searchParams.get('expires_at'))).toBeGreaterThan(Date.now() / 1000);
    }
  });

  it('rejects unsafe ids without fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const id of ['', '../x', 'a/../b', '/abs', 'a b', 'a?b=c', 'a\\b']) {
      expect(await store().get(id)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes a timeout signal and treats a failed or aborted fetch as not found', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await store().get(PAYMENT)).toBeNull();
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it('returns null on a non-OK response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 404 })));
    expect(await store().get(PAYMENT)).toBeNull();
  });
});
