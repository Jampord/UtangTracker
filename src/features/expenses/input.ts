import { z } from 'zod';
import { isIsoDate } from '@/lib/dates';
import { amountSchema, parseAmount } from '@/lib/money';
import { checkExactSplits } from './split';

export type ExpenseMode = 'equal' | 'exact' | 'iou';

export type ExpenseInput = {
  description: string;
  amount: string;
  payerMemberId: string;
  mode: ExpenseMode;
  participantIds: string[];
  exactAmounts: Record<string, string>;
  debtorMemberId: string | null;
  occurredOn: string;
  dueOn: string | null;
};

const BAD_DATE = 'Pick a valid date.';
const BAD_AMOUNT = 'Enter an amount, like 1,250.50.';

/** The positive exact amounts, in centavos, or null when one of them can't be read. */
export function exactEntries(exactAmounts: Record<string, string>): Array<{ memberId: string; amountCentavos: number }> | null {
  const entries: Array<{ memberId: string; amountCentavos: number }> = [];
  for (const [memberId, text] of Object.entries(exactAmounts)) {
    if (text.trim() === '') continue;
    const centavos = parseAmount(text);
    if (centavos === null) return null;
    if (centavos > 0) entries.push({ memberId, amountCentavos: centavos });
  }
  return entries;
}

const schema = z
  .object({
    description: z
      .string()
      .transform((s) => s.trim().replace(/\s+/g, ' '))
      .pipe(z.string().min(1, 'Describe the expense.').max(80, 'Use 80 characters or fewer.')),
    amount: z.string().superRefine((text, ctx) => {
      const result = amountSchema.safeParse(text);
      if (!result.success) ctx.addIssue({ code: 'custom', message: result.error.issues[0].message });
    }),
    payerMemberId: z.string().min(1, "That person isn't in this group anymore."),
    mode: z.enum(['equal', 'exact', 'iou']),
    participantIds: z.array(z.string()),
    exactAmounts: z.record(z.string(), z.string()),
    debtorMemberId: z.string().nullable(),
    occurredOn: z.string().refine(isIsoDate, BAD_DATE),
    dueOn: z
      .string()
      .nullable()
      .transform((v) => (v === '' ? null : v))
      .refine((v) => v === null || isIsoDate(v), BAD_DATE),
  })
  .superRefine((input, ctx) => {
    if (input.mode === 'equal' && input.participantIds.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['participantIds'], message: 'Pick at least one person to split with.' });
    }
    if (input.mode === 'iou' && (!input.debtorMemberId || input.debtorMemberId === input.payerMemberId)) {
      ctx.addIssue({ code: 'custom', path: ['debtorMemberId'], message: 'Pick someone other than the person who paid.' });
    }
    if (input.mode === 'exact') {
      const entries = exactEntries(input.exactAmounts);
      if (entries === null) {
        ctx.addIssue({ code: 'custom', path: ['exactAmounts'], message: BAD_AMOUNT });
      } else {
        // An unreadable total already has its own error on the amount field.
        const total = amountSchema.safeParse(input.amount);
        const message = total.success ? checkExactSplits(total.data, entries) : null;
        if (message) ctx.addIssue({ code: 'custom', path: ['exactAmounts'], message });
      }
    }
    if (input.dueOn !== null && input.dueOn < input.occurredOn) {
      ctx.addIssue({ code: 'custom', path: ['dueOn'], message: "The due date can't be before the expense date." });
    }
  });

/** Validates the expense form on the client and again in the service. The amount stays as typed. */
export const expenseInputSchema: z.ZodType<ExpenseInput, unknown> = schema;
