import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { parseEnv } from '@/env';
import { MAX_RECEIPT_BYTES, sniffImageType, type ReceiptContentType } from './sniff';

export { MAX_RECEIPT_BYTES };

export type StoredReceipt = { bytes: Uint8Array; contentType: ReceiptContentType };

export type ReceiptStore = {
  put(input: { groupId: string; paymentId: string; bytes: Uint8Array }): Promise<string>;
  get(publicId: string): Promise<StoredReceipt | null>;
};

const SEGMENT = /^[A-Za-z0-9_-]+$/;
const CLOUDINARY_ID = /^[A-Za-z0-9_][A-Za-z0-9_/-]*$/;
const PUBLIC_ID = /^receipts\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/;

function withType(bytes: Uint8Array): StoredReceipt | null {
  const contentType = sniffImageType(bytes);
  return contentType ? { bytes, contentType } : null;
}

export function createFileReceiptStore(dir: string): ReceiptStore {
  return {
    async put({ groupId, paymentId, bytes }) {
      if (!SEGMENT.test(groupId) || !SEGMENT.test(paymentId)) {
        throw new Error('Invalid receipt id for file receipt store');
      }
      const publicId = `receipts/${groupId}/${paymentId}`;
      const path = join(dir, groupId, `${paymentId}.img`);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, bytes);
      return publicId;
    },
    async get(publicId) {
      if (!PUBLIC_ID.test(publicId)) return null;
      const [, groupId, paymentId] = publicId.split('/');
      try {
        return withType(new Uint8Array(await readFile(join(dir, groupId, `${paymentId}.img`))));
      } catch {
        return null;
      }
    },
  };
}

export function createCloudinaryReceiptStore(config: {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}): ReceiptStore {
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });
  return {
    async put({ groupId, paymentId, bytes }) {
      const result = await new Promise<{ public_id: string }>((resolve, reject) => {
        cloudinary.uploader
          .upload_stream(
            {
              type: 'private',
              folder: `receipts/${groupId}`,
              public_id: paymentId,
              format: 'webp',
              overwrite: true,
              resource_type: 'image',
            },
            (error, res) => (res ? resolve(res) : reject(error ?? new Error('Receipt upload failed'))),
          )
          .end(Buffer.from(bytes));
      });
      return result.public_id;
    },
    async get(publicId) {
      if (!CLOUDINARY_ID.test(publicId) || publicId.includes('..')) return null;
      const url = cloudinary.utils.private_download_url(publicId, 'webp', {
        type: 'private',
        expires_at: Math.floor(Date.now() / 1000) + 60,
      });
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) return null;
        return withType(new Uint8Array(await res.arrayBuffer()));
      } catch {
        return null;
      }
    },
  };
}

export function getReceiptStore(): ReceiptStore | null {
  const env = parseEnv(process.env);
  if (env.RECEIPT_STORE === 'file') {
    if (env.VERCEL_ENV === 'production') throw new Error('File receipt store is not allowed in production');
    return createFileReceiptStore(env.RECEIPT_DIR);
  }
  if (env.RECEIPT_STORE === 'cloudinary') {
    return createCloudinaryReceiptStore({
      cloudName: env.CLOUDINARY_CLOUD_NAME!,
      apiKey: env.CLOUDINARY_API_KEY!,
      apiSecret: env.CLOUDINARY_API_SECRET!,
    });
  }
  return null;
}

export async function prepareReceipt(file: File | null): Promise<Uint8Array | null> {
  if (!file || file.size === 0) return null;
  if (file.size > MAX_RECEIPT_BYTES) throw new Error('That image is too big. Try a screenshot instead of a photo.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffImageType(bytes)) throw new Error('Use a screenshot or photo (JPEG or WebP).');
  return bytes;
}
