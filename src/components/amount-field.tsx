'use client';

import { forwardRef } from 'react';
import { cn } from '@/lib/utils';
import { formatAmountInput, parseAmount } from '@/lib/money';

type Props = Omit<React.ComponentProps<'input'>, 'type' | 'inputMode'>;

function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Amount input with ₱ inside. On blur, readable text is reformatted ("1250" → "1,250.00"). */
export const AmountField = forwardRef<HTMLInputElement, Props>(function AmountField(
  { className, onBlur, ...props },
  ref,
) {
  return (
    <div
      className={cn(
        'flex h-12 items-center gap-2 rounded-control border border-input bg-card px-3.5 text-[17px] has-[input:focus-visible]:border-ring has-[input:focus-visible]:shadow-[0_0_0_3px_var(--halo)] has-[input[aria-invalid=true]]:border-owe',
        className,
      )}
    >
      <span aria-hidden className="font-medium text-muted-foreground">
        ₱
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent tabular-nums outline-none focus-visible:shadow-none"
        onBlur={(e) => {
          const centavos = parseAmount(e.currentTarget.value);
          if (centavos !== null && centavos > 0) {
            const formatted = formatAmountInput(centavos);
            if (formatted !== e.currentTarget.value) setNativeValue(e.currentTarget, formatted);
          }
          onBlur?.(e);
        }}
        {...props}
      />
    </div>
  );
});
