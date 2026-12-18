'use client';

import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ImagePlus, Wallet } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { AmountField } from '@/components/amount-field';
import { BackLink } from '@/components/back-link';
import { EmptyState } from '@/components/empty-state';
import { flashToast } from '@/components/flash';
import { FieldError, FieldHelp } from '@/components/form-bits';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { recordPaymentAction } from '@/features/payments/actions';
import { paymentInputSchema } from '@/features/payments/input';
import { formatAmountInput, formatMoney, parseAmount } from '@/lib/money';
import { compressReceipt, UNREADABLE_IMAGE } from '@/lib/receipts/compress';
import { useHydrated } from '@/lib/use-hydrated';

export type FormPayable = {
  memberId: string;
  name: string;
  direction: 'pay' | 'receive';
  maxCentavos: number;
  currency: string;
  isPlaceholder: boolean;
};

type Direction = FormPayable['direction'];
type Fields = { amount: string; referenceNo: string; note: string };

const PAID = 'I paid';
const RECEIVED = 'I received';
const GENERIC = 'Something went wrong. Try again.';

const SELECT =
  'h-12 w-full min-w-0 appearance-none rounded-control border border-input bg-card pr-10 pl-3.5 text-[17px] outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_var(--halo)]';

type Props = {
  groupId: string;
  groupName: string;
  viewerMemberId: string;
  payables: FormPayable[];
  initialMemberId: string | null;
  receiptsEnabled: boolean;
};

export function PaymentForm({
  groupId,
  groupName,
  viewerMemberId,
  payables,
  initialMemberId,
  receiptsEnabled,
}: Props) {
  const start = payables.find((p) => p.memberId === initialMemberId) ?? payables[0];
  const [paymentId] = useState(() => crypto.randomUUID());
  const [direction, setDirection] = useState<Direction>(start?.direction ?? 'pay');
  const [memberId, setMemberId] = useState(start?.memberId ?? '');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors },
  } = useForm<Fields>({
    defaultValues: {
      amount: start ? formatAmountInput(start.maxCentavos) : '',
      referenceNo: '',
      note: '',
    },
  });

  const amountText = useWatch({ control, name: 'amount' });
  const options = payables.filter((p) => p.direction === direction);
  const chosen = options.find((p) => p.memberId === memberId);
  const typed = parseAmount(amountText ?? '');
  const tooMuch = chosen && typed !== null && typed > chosen.maxCentavos;
  const amountError =
    errors.amount?.message ??
    (tooMuch ? `More than what's owed. The most you can record is ${formatMoney(chosen.maxCentavos)}.` : null);

  function choose(next: FormPayable | undefined) {
    setMemberId(next?.memberId ?? '');
    setValue('amount', next ? formatAmountInput(next.maxCentavos) : '', { shouldValidate: false });
  }

  function changeDirection(label: string) {
    const next: Direction = label === PAID ? 'pay' : 'receive';
    setDirection(next);
    choose(payables.find((p) => p.direction === next));
  }

  async function save(values: Fields) {
    if (!chosen || tooMuch) return;
    const input = {
      id: paymentId,
      fromMemberId: direction === 'pay' ? viewerMemberId : chosen.memberId,
      toMemberId: direction === 'pay' ? chosen.memberId : viewerMemberId,
      ...values,
    };
    const parsed = paymentInputSchema.safeParse(input);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'amount' || field === 'referenceNo' || field === 'note') {
          setError(field, { message: issue.message });
        } else {
          setServerError(issue.message);
        }
      }
      return;
    }
    setServerError(null);
    setSubmitting(true);
    try {
      const body = new FormData();
      for (const [key, value] of Object.entries(input)) body.append(key, value);
      if (receipt) body.append('receipt', await compressReceipt(receipt), 'receipt.webp');
      const result = await recordPaymentAction(groupId, body);
      if (!result.ok) {
        setServerError(result.error);
        setSubmitting(false);
        return;
      }
      flashToast('Payment recorded');
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${groupId}`);
    } catch (e) {
      setServerError(e instanceof Error && (e.message === 'Could not process that image.' || e.message === UNREADABLE_IMAGE) ? e.message : GENERIC);
      setSubmitting(false);
    }
  }

  const help = chosen
    ? direction === 'pay'
      ? `You owe ${chosen.name} ${formatMoney(chosen.maxCentavos, chosen.currency)}. ${
          chosen.isPlaceholder ? 'It counts right away.' : `${chosen.name} will confirm before it counts.`
        }`
      : `${chosen.name} owes you ${formatMoney(chosen.maxCentavos, chosen.currency)}. It counts right away.`
    : null;

  const header = (
    <div>
      <BackLink href={`/groups/${groupId}`} label={groupName} />
      <h1 className="text-[22px] leading-7 font-[650]">Record payment</h1>
    </div>
  );

  if (payables.length === 0) {
    return (
      <div className="flex flex-1 flex-col gap-6">
        {header}
        <div className="rounded-panel bg-card">
          <EmptyState icon={Wallet} text="Nothing to settle right now." />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(save)} className="flex flex-1 flex-col gap-6" noValidate>
      {header}
      <div className="flex flex-col gap-5">
        <Segmented
          label="Who paid"
          hideLabel
          options={[PAID, RECEIVED]}
          value={direction === 'pay' ? PAID : RECEIVED}
          onChange={changeDirection}
          icons={{ [PAID]: ArrowUpRight, [RECEIVED]: ArrowDownLeft }}
        />
        <div>
          <div className="flex gap-3">
            <div className="min-w-0 flex-1">
              <Label htmlFor="payment-person" className="mb-2">
                {direction === 'pay' ? 'Paid to' : 'Received from'}
              </Label>
              <div className="relative">
                <select
                  id="payment-person"
                  className={SELECT}
                  value={memberId}
                  disabled={options.length === 0}
                  onChange={(e) => choose(options.find((p) => p.memberId === e.target.value))}
                >
                  {options.length === 0 && <option value="">Nobody</option>}
                  {options.map((p) => (
                    <option key={p.memberId} value={p.memberId}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.75}
                />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <Label htmlFor="payment-amount" className="mb-2">
                Amount
              </Label>
              <AmountField
                id="payment-amount"
                aria-invalid={amountError ? true : undefined}
                {...register('amount')}
              />
            </div>
          </div>
          {amountError ? (
            <FieldError>{amountError}</FieldError>
          ) : help ? (
            <FieldHelp className="tabular-nums">{help}</FieldHelp>
          ) : (
            <FieldHelp>
              {direction === 'pay' ? 'You have nothing to pay right now.' : 'Nobody owes you right now.'}
            </FieldHelp>
          )}
        </div>
        <div>
          <Label htmlFor="payment-reference" className="mb-2">
            Reference no. (optional)
          </Label>
          <Input
            id="payment-reference"
            maxLength={40}
            autoComplete="off"
            placeholder="GCash or Maya reference"
            aria-invalid={errors.referenceNo ? true : undefined}
            {...register('referenceNo')}
          />
          {errors.referenceNo && <FieldError>{errors.referenceNo.message}</FieldError>}
        </div>
        <div>
          <Label htmlFor="payment-note" className="mb-2">
            Note (optional)
          </Label>
          <Input
            id="payment-note"
            maxLength={140}
            autoComplete="off"
            placeholder="Add a note"
            aria-invalid={errors.note ? true : undefined}
            {...register('note')}
          />
          {errors.note && <FieldError>{errors.note.message}</FieldError>}
        </div>
        {receiptsEnabled && (
          <div>
            <Label htmlFor="payment-receipt" className="mb-2">
              Screenshot (optional)
            </Label>
            <label
              htmlFor="payment-receipt"
              className="flex min-h-[72px] cursor-pointer items-center justify-center gap-2 rounded-control border border-dashed border-input bg-card px-4 text-[15px] font-semibold text-muted-foreground has-focus-visible:border-ring has-focus-visible:shadow-[0_0_0_3px_var(--halo)]"
            >
              <ImagePlus aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{receipt ? receipt.name : 'Add a screenshot'}</span>
              <input
                id="payment-receipt"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        )}
      </div>
      <ActionBar>
        {serverError && <FieldError>{serverError}</FieldError>}
        <Button type="submit" className="w-full" disabled={!hydrated || submitting || !chosen}>
          Record payment
        </Button>
      </ActionBar>
    </form>
  );
}
