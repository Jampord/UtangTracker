import { describe, expect, it } from 'vitest';
import { sniffImageType } from './sniff';

const webp = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x10, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe('sniffImageType', () => {
  it('recognizes WebP', () => expect(sniffImageType(webp)).toBe('image/webp'));
  it('recognizes JPEG', () =>
    expect(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]))).toBe('image/jpeg'));
  it('rejects text', () => expect(sniffImageType(Buffer.from('hello world'))).toBeNull());
  it('rejects PNG', () =>
    expect(sniffImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBeNull());
  it('rejects RIFF that is not WebP and short input', () => {
    expect(sniffImageType(Buffer.from('RIFF\0\0\0\0WAVEfmt '))).toBeNull();
    expect(sniffImageType(new Uint8Array(0))).toBeNull();
  });
});
