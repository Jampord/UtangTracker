'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db/client';
import type { Db } from '@/db/types';
import { runAction, type ActionResult } from '@/lib/action';
import { requireUser } from '@/lib/auth/session';
import { DomainError } from '@/lib/errors';
import { getReceiptStore, prepareReceipt } from '@/lib/receipts/store';
import { requireMembership } from '@/features/members/membership';
import { cancelPayment, confirmPayment, createPayment, rejectPayment, undoPayment } from './service';

const BAD_INPUT = 'Something went wrong. Try again.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidatePayment(groupId: string, paymentId: string) {
  revalidatePath('/');
  revalidatePath(`/groups/${groupId}`);
  revalidatePath(`/groups/${groupId}/payments`);
  revalidatePath(`/groups/${groupId}/payments/${paymentId}`);
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function recordPaymentAction(
  groupId: string,
  formData: FormData,
): Promise<ActionResult<{ paymentId: string }>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || !(formData instanceof FormData)) throw new Error(BAD_INPUT);
    const data = {
      id: text(formData, 'id'),
      fromMemberId: text(formData, 'fromMemberId'),
      toMemberId: text(formData, 'toMemberId'),
      amount: text(formData, 'amount'),
      referenceNo: text(formData, 'referenceNo'),
      note: text(formData, 'note'),
    };
    // Only people in the group may put a file in its storage.
    await requireMembership(db, groupId, user.id);

    const file = formData.get('receipt');
    let bytes: Uint8Array | null = null;
    try {
      bytes = await prepareReceipt(file instanceof File ? file : null);
    } catch (e) {
      throw new DomainError('INVALID', e instanceof Error ? e.message : BAD_INPUT);
    }
    let proofPublicId: string | null = null;
    if (bytes) {
      const store = getReceiptStore();
      if (!store) throw new DomainError('INVALID', 'Screenshots are not available right now.');
      if (!UUID.test(data.id)) throw new DomainError('INVALID', BAD_INPUT);
      proofPublicId = await store.put({ groupId, paymentId: data.id, bytes });
    }

    const result = await createPayment(db, { actorUserId: user.id, groupId, data, proofPublicId });
    revalidatePayment(groupId, result.id);
    return { paymentId: result.id };
  });
}

type Resolve = (
  db: Db,
  input: { actorUserId: string; groupId: string; paymentId: string },
) => Promise<unknown>;

async function resolve(run: Resolve, groupId: string, paymentId: string): Promise<ActionResult<null>> {
  const user = await requireUser();
  return runAction(async () => {
    if (typeof groupId !== 'string' || typeof paymentId !== 'string') throw new Error(BAD_INPUT);
    await run(db, { actorUserId: user.id, groupId, paymentId });
    revalidatePayment(groupId, paymentId);
    return null;
  });
}

export async function confirmPaymentAction(groupId: string, paymentId: string): Promise<ActionResult<null>> {
  return resolve(confirmPayment, groupId, paymentId);
}

export async function rejectPaymentAction(groupId: string, paymentId: string): Promise<ActionResult<null>> {
  return resolve(rejectPayment, groupId, paymentId);
}

export async function cancelPaymentAction(groupId: string, paymentId: string): Promise<ActionResult<null>> {
  return resolve(cancelPayment, groupId, paymentId);
}

export async function undoPaymentAction(groupId: string, paymentId: string): Promise<ActionResult<null>> {
  return resolve(undoPayment, groupId, paymentId);
}
