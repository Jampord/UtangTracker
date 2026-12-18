import { afterEach, describe, expect, it, vi } from 'vitest';
import { compressReceipt, UNREADABLE_IMAGE } from './compress';

afterEach(() => vi.unstubAllGlobals());

describe('compressReceipt', () => {
  it('says what to use when the browser cannot decode the image', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('bad', 'InvalidStateError')));
    await expect(compressReceipt(new File(['x'], 'r.heic'))).rejects.toThrow(UNREADABLE_IMAGE);
    expect(UNREADABLE_IMAGE).toBe('Use a screenshot or photo (JPEG or WebP).');
  });
});
