import { formatMoney } from '@/lib/money';
import type { PaymentDetail } from './service';

/** Worded from the viewer's side: the recipient, or the payer undoing it for a recipient with no account. */
export function undoPrompt(p: PaymentDetail, viewerId: string): string {
  const amount = formatMoney(p.amountCentavos, p.currency);
  return p.to.id === viewerId
    ? `Undo this payment? ${p.from.name} will owe you ${amount} again.`
    : `Undo this payment? You will owe ${p.to.name} ${amount} again.`;
}
