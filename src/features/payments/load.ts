import { notFound } from 'next/navigation';
import { db } from '@/db/client';
import { DomainError } from '@/lib/errors';
import { getPaymentDetail, type PaymentDetail } from './service';

export async function loadPaymentOrNotFound(
  actorUserId: string,
  groupId: string,
  paymentId: string,
): Promise<PaymentDetail> {
  let detail: PaymentDetail | null = null;
  try {
    detail = await getPaymentDetail(db, { actorUserId, groupId, paymentId });
  } catch (e) {
    if (!(e instanceof DomainError && e.code === 'NOT_FOUND')) throw e;
  }
  if (!detail) notFound();
  return detail;
}
