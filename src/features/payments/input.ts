import { z } from 'zod';
import { amountSchema } from '@/lib/money';
import { UUID } from '@/lib/uuid';

const GONE = "That person isn't in this group anymore.";

/** What the payment form submits. */
export type PaymentInput = {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amount: string;
  referenceNo: string;
  note: string;
};

/** The form input after validation: blank optional fields become null. */
export type ParsedPayment = Omit<PaymentInput, 'referenceNo' | 'note'> & {
  referenceNo: string | null;
  note: string | null;
};

const optionalText = (max: number, tidy: (s: string) => string) =>
  z
    .string()
    .transform((s) => {
      const t = tidy(s);
      return t === '' ? null : t;
    })
    .refine((t) => t === null || t.length <= max, `Use ${max} characters or fewer.`);

const schema = z.object({
  id: z.string().min(1),
  fromMemberId: z.string().regex(UUID, GONE),
  toMemberId: z.string().regex(UUID, GONE),
  amount: z.string().superRefine((text, ctx) => {
    const result = amountSchema.safeParse(text);
    if (!result.success) ctx.addIssue({ code: 'custom', message: result.error.issues[0].message });
  }),
  referenceNo: optionalText(40, (s) => s.trim()),
  note: optionalText(140, (s) => s.trim().replace(/\s+/g, ' ')),
});

/** Validates the payment form on the client and again in the service. The amount stays as typed. */
export const paymentInputSchema: z.ZodType<ParsedPayment, unknown> = schema;
