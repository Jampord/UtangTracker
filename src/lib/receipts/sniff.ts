export const MAX_RECEIPT_BYTES = 1_000_000;

export type ReceiptContentType = 'image/webp' | 'image/jpeg';

const ascii = (bytes: Uint8Array, start: number, text: string) =>
  [...text].every((ch, i) => bytes[start + i] === ch.charCodeAt(0));

export function sniffImageType(bytes: Uint8Array): ReceiptContentType | null {
  if (bytes.length >= 12 && ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return 'image/webp';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}
