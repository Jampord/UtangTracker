'use client';

import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { ChevronDown, Divide, Info, List, User } from 'lucide-react';
import { toast } from 'sonner';
import { ActionBar } from '@/components/action-bar';
import { AmountField } from '@/components/amount-field';
import { Avatar } from '@/components/avatar';
import { DateField } from '@/components/date-field';
import { BackLink } from '@/components/back-link';
import { flashToast } from '@/components/flash';
import { FieldError, FieldHelp } from '@/components/form-bits';
import { Segmented } from '@/components/segmented';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createExpenseAction, updateExpenseAction } from '@/features/expenses/actions';
import {
  exactEntries,
  expenseInputSchema,
  type ExpenseInput,
  type ExpenseMode,
} from '@/features/expenses/input';
import { formatMoney, parseAmount } from '@/lib/money';
import { useHydrated } from '@/lib/use-hydrated';
import { cn } from '@/lib/utils';

export type FormMember = { id: string; name: string };

const MODES: Record<string, ExpenseMode> = {
  'Split equally': 'equal',
  Exact: 'exact',
  'One owes': 'iou',
};
const MODE_LABEL: Record<ExpenseMode, string> = {
  equal: 'Split equally',
  exact: 'Exact',
  iou: 'One owes',
};
const GENERIC = 'Something went wrong. Try again.';

const SELECT =
  'h-12 w-full min-w-0 appearance-none rounded-control border border-input bg-card pr-10 pl-3.5 text-[17px] outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_var(--halo)] aria-invalid:border-owe';

function SelectBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      {children}
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.75}
      />
    </div>
  );
}

type Props = {
  groupId: string;
  groupName: string;
  viewerMemberId: string;
  members: FormMember[];
  defaults: ExpenseInput;
  edit?: { expenseId: string; updatedAt: string };
  /** Shown above the fields, for things the person should check before saving. */
  notice?: string;
};

export function ExpenseForm({ groupId, groupName, viewerMemberId, members, defaults, edit, notice }: Props) {
  const [expenseId] = useState(() => edit?.expenseId ?? crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const [duplicate, setDuplicate] = useState<{
    message: string;
    values: ExpenseInput;
  } | null>(null);
  const hydrated = useHydrated();

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ExpenseInput, unknown, ExpenseInput>({
    resolver: zodResolver(expenseInputSchema as unknown as z.ZodType<ExpenseInput, ExpenseInput>),
    defaultValues: defaults,
  });
  const [amount, payer, mode, participants, exact, debtor] = useWatch({
    control,
    name: ['amount', 'payerMemberId', 'mode', 'participantIds', 'exactAmounts', 'debtorMemberId'],
  });
  const total = parseAmount(amount ?? '');
  // exactAmounts holds one field per member, so its own error lands under "root".
  const exactErrors = errors.exactAmounts as { root?: { message?: string }; message?: string } | undefined;
  const exactError = exactErrors?.root?.message ?? exactErrors?.message;
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '';
  const label = (m: FormMember) => (m.id === viewerMemberId ? `${m.name} (you)` : m.name);

  async function save(values: ExpenseInput, confirmDuplicate = false) {
    setDuplicate(null);
    setSubmitting(true);
    try {
      if (edit) {
        const result = await updateExpenseAction(groupId, expenseId, values, edit.updatedAt);
        if (!result.ok) {
          toast.error(result.error);
          setSubmitting(false);
          return;
        }
        flashToast('Expense updated');
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/groups/${groupId}/expenses/${expenseId}`);
        return;
      }
      const result = await createExpenseAction(groupId, expenseId, values, confirmDuplicate);
      if (!result.ok) {
        toast.error(result.error);
        setSubmitting(false);
        return;
      }
      if (result.data.status === 'possible_duplicate') {
        setDuplicate({ message: result.data.message, values });
        setSubmitting(false);
        return;
      }
      flashToast('Expense added');
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${groupId}`);
    } catch {
      toast.error(GENERIC);
      setSubmitting(false);
    }
  }

  let equalLine: string | null = null;
  if (mode === 'equal' && total && total > 0 && participants.length > 0) {
    const base = Math.floor(total / participants.length);
    equalLine =
      total % participants.length === 0 ? `${formatMoney(base)} each` : `About ${formatMoney(base)} each`;
  }

  let exactLine: React.ReactNode = null;
  if (mode === 'exact' && total && total > 0) {
    const entries = exactEntries(exact ?? {});
    if (entries) {
      const sum = entries.reduce((s, e) => s + e.amountCentavos, 0);
      if (sum < total) {
        exactLine = (
          <>
            Left to assign: <span className="text-owe">{formatMoney(total - sum)}</span>
          </>
        );
      } else if (sum > total) {
        exactLine = (
          <>
            <span className="text-owe">{formatMoney(sum - total)}</span> over the total
          </>
        );
      }
    }
  }

  const others = members.filter((m) => m.id !== payer);
  const iouHelp =
    mode === 'iou' && payer === viewerMemberId && debtor && total && total > 0
      ? `${nameOf(debtor)} will owe you ${formatMoney(total)}.`
      : null;

  return (
    <form onSubmit={handleSubmit((values) => save(values))} className="flex flex-1 flex-col gap-6" noValidate>
      <div>
        <BackLink
          href={edit ? `/groups/${groupId}/expenses/${expenseId}` : `/groups/${groupId}`}
          label={groupName}
        />
        <h1 className="text-[22px] leading-7 font-[650]">{edit ? 'Edit expense' : 'Add expense'}</h1>
      </div>
      {notice && (
        <p className="-mt-2 flex items-start gap-1.5 rounded-control bg-card px-3.5 py-3 text-[15px]">
          <Info
            aria-hidden
            className="mt-0.5 size-[17px] shrink-0 text-muted-foreground"
            strokeWidth={1.75}
          />
          {notice}
        </p>
      )}

      <div className="flex flex-col gap-5">
        <div>
          <Label htmlFor="expense-description" className="mb-2">
            What was it for?
          </Label>
          <Input
            id="expense-description"
            maxLength={80}
            autoComplete="off"
            aria-invalid={errors.description ? true : undefined}
            {...register('description')}
          />
          {errors.description && <FieldError>{errors.description.message}</FieldError>}
        </div>

        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Label htmlFor="expense-amount" className="mb-2">
              Amount
            </Label>
            <AmountField
              id="expense-amount"
              aria-invalid={errors.amount ? true : undefined}
              {...register('amount')}
            />
          </div>
          <div className="min-w-0 flex-1">
            <Label htmlFor="expense-payer" className="mb-2">
              Paid by
            </Label>
            <SelectBox>
              <select
                id="expense-payer"
                className={SELECT}
                {...register('payerMemberId', {
                  onChange: (e) => {
                    if (getValues('debtorMemberId') === e.target.value) setValue('debtorMemberId', '');
                  },
                })}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {label(m)}
                  </option>
                ))}
              </select>
            </SelectBox>
          </div>
        </div>
        {errors.amount && <FieldError>{errors.amount.message}</FieldError>}
        {errors.payerMemberId && <FieldError>{errors.payerMemberId.message}</FieldError>}

        <Segmented
          label="How to split"
          hideLabel
          options={Object.keys(MODES)}
          value={MODE_LABEL[mode]}
          onChange={(v) => setValue('mode', MODES[v])}
          icons={{ 'Split equally': Divide, Exact: List, 'One owes': User }}
        />

        {mode === 'equal' && (
          <div>
            <Controller
              control={control}
              name="participantIds"
              render={({ field }) => (
                <fieldset className="divide-y divide-border overflow-hidden rounded-panel bg-card">
                  <legend className="sr-only">Split between</legend>
                  {members.map((m) => {
                    const checked = field.value.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex min-h-[52px] cursor-pointer items-center gap-3 px-4 py-2"
                      >
                        <input
                          type="checkbox"
                          aria-label={label(m)}
                          checked={checked}
                          onChange={() =>
                            field.onChange(
                              checked
                                ? field.value.filter((id) => id !== m.id)
                                : members
                                    .map((x) => x.id)
                                    .filter((id) => id === m.id || field.value.includes(id)),
                            )
                          }
                          className="size-[22px] shrink-0 cursor-pointer accent-mango"
                        />
                        <Avatar id={m.id} name={m.name} size={28} />
                        <span className="truncate text-[15px]">{label(m)}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
            />
            {equalLine && <FieldHelp className="tabular-nums">{equalLine}</FieldHelp>}
            {errors.participantIds && <FieldError>{errors.participantIds.message}</FieldError>}
          </div>
        )}

        {mode === 'exact' && (
          <div>
            <div className="divide-y divide-border overflow-hidden rounded-panel bg-card">
              {members.map((m) => (
                <div key={m.id} className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2">
                  <label htmlFor={`exact-${m.id}`} className="flex min-w-0 items-center gap-3">
                    <Avatar id={m.id} name={m.name} size={28} />
                    <span className="truncate text-[15px]">{label(m)}</span>
                  </label>
                  <AmountField
                    id={`exact-${m.id}`}
                    className="h-10 w-[8.5rem] shrink-0 text-[15px]"
                    aria-invalid={exactError ? true : undefined}
                    {...register(`exactAmounts.${m.id}`)}
                  />
                </div>
              ))}
            </div>
            {exactLine && <p className="mt-2.5 px-1 text-[15px] font-semibold tabular-nums">{exactLine}</p>}
            {exactError && <FieldError>{exactError}</FieldError>}
          </div>
        )}

        {mode === 'iou' && (
          <div>
            <Label htmlFor="expense-debtor" className="mb-2">
              Who owes?
            </Label>
            <SelectBox>
              <select
                id="expense-debtor"
                className={SELECT}
                aria-invalid={errors.debtorMemberId ? true : undefined}
                {...register('debtorMemberId')}
              >
                <option value="">Pick someone</option>
                {others.map((m) => (
                  <option key={m.id} value={m.id}>
                    {label(m)}
                  </option>
                ))}
              </select>
            </SelectBox>
            {errors.debtorMemberId && <FieldError>{errors.debtorMemberId.message}</FieldError>}
            {iouHelp && <FieldHelp className="tabular-nums">{iouHelp}</FieldHelp>}
          </div>
        )}

        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Label htmlFor="expense-date" className="mb-2">
              Date
            </Label>
            <Controller
              control={control}
              name="occurredOn"
              render={({ field }) => (
                <DateField
                  id="expense-date"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={!!errors.occurredOn}
                  describedBy={errors.occurredOn ? 'expense-date-error' : undefined}
                />
              )}
            />
            {errors.occurredOn && <FieldError id="expense-date-error">{errors.occurredOn.message}</FieldError>}
          </div>
          <div className="min-w-0 flex-1">
            <Label htmlFor="expense-due" className="mb-2">
              Due date (optional)
            </Label>
            <Controller
              control={control}
              name="dueOn"
              render={({ field }) => (
                <DateField
                  id="expense-due"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  clearable
                  clearLabel="Clear due date"
                  invalid={!!errors.dueOn}
                  describedBy={errors.dueOn ? 'expense-due-error' : undefined}
                />
              )}
            />
            {errors.dueOn && <FieldError id="expense-due-error">{errors.dueOn.message}</FieldError>}
          </div>
        </div>
      </div>

      <ActionBar>
        <Button type="submit" className="w-full" disabled={!hydrated || submitting}>
          Save
        </Button>
      </ActionBar>

      <AlertDialog open={duplicate !== null} onOpenChange={(open) => !open && setDuplicate(null)}>
        <AlertDialogContent className="max-w-[22rem] gap-3 rounded-dialog p-6 data-[size=default]:max-w-[22rem] data-[size=default]:sm:max-w-[22rem]">
          <AlertDialogTitle className="text-[19px] font-semibold">Already added?</AlertDialogTitle>
          <AlertDialogDescription className="text-[15px] text-foreground tabular-nums">
            {duplicate?.message}
          </AlertDialogDescription>
          <div className={cn('mt-2 flex flex-col gap-2')}>
            <Button
              type="button"
              className="w-full"
              onClick={() => duplicate && save(duplicate.values, true)}
            >
              Save anyway
            </Button>
            <Button type="button" variant="secondary" className="w-full" offlineOk onClick={() => setDuplicate(null)}>
              Cancel
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
