import { z } from 'zod';

export const MAX_CENTAVOS = 1_000_000_000;

const AMOUNT = /^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/;

export function parseAmount(input: string): number | null {
  const text = input.replace(/[₱\s]/g, '');
  const match = AMOUNT.exec(text);
  if (!match) return null;
  const pesos = Number(match[1].replace(/,/g, ''));
  const centavos = match[3] ? Number(match[3].slice(1).padEnd(2, '0')) : 0;
  return pesos * 100 + centavos;
}

export const amountSchema: z.ZodType<number, string> = z.string().transform((text, ctx) => {
  const centavos = parseAmount(text);
  if (centavos === null) {
    ctx.addIssue({ code: 'custom', message: 'Enter an amount, like 1,250.50.' });
    return z.NEVER;
  }
  if (centavos <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Amount must be more than ₱0.' });
    return z.NEVER;
  }
  if (centavos > MAX_CENTAVOS) {
    ctx.addIssue({ code: 'custom', message: "Amount can't be more than ₱10,000,000." });
    return z.NEVER;
  }
  return centavos;
});

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(centavos: number, currency = 'PHP'): string {
  let f = formatters.get(currency);
  if (!f) {
    f = new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    formatters.set(currency, f);
  }
  return f.format(centavos / 100);
}

const inputFormat = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** For amount inputs: 125000 → "1,250.00" (no currency sign). */
export function formatAmountInput(centavos: number): string {
  return inputFormat.format(centavos / 100);
}

/** For messages: 125000 → "₱1,250", 125050 → "₱1,250.50". */
export function formatMoneyShort(centavos: number, currency = 'PHP'): string {
  const full = formatMoney(centavos, currency);
  return centavos % 100 === 0 ? full.replace(/\.00$/, '') : full;
}
