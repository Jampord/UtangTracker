import { db } from '@/db/client';
import { DomainError } from '@/lib/errors';
import { requireUser } from '@/lib/auth/session';
import { getProofLocation } from '@/features/payments/service';
import { getReceiptStore } from '@/lib/receipts/store';

const notFound = () => new Response('Not found', { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ groupId: string; paymentId: string }> },
) {
  const { groupId, paymentId } = await params;
  const user = await requireUser();
  let publicId: string | null;
  try {
    publicId = await getProofLocation(db, { actorUserId: user.id, groupId, paymentId });
  } catch (e) {
    if (e instanceof DomainError && e.code === 'NOT_FOUND') return notFound();
    throw e;
  }
  if (!publicId) return notFound();
  const receipt = await getReceiptStore()?.get(publicId);
  if (!receipt) return notFound();
  return new Response(Buffer.from(receipt.bytes), {
    headers: {
      'Content-Type': receipt.contentType,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
