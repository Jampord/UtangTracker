'use client';

import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Amount } from '@/components/amount';
import { cn } from '@/lib/utils';

export function EveryoneBalances({
  lines,
}: {
  lines: Array<{ key: string; text: string; amountCentavos: number; currency: string }>;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="border-t border-border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2 text-left text-[15px] font-semibold"
      >
        Everyone&apos;s balances
        <span className="flex items-center gap-2">
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-background px-2 text-[13px] tabular-nums">
            {lines.length}
          </span>
          <ChevronDown
            aria-hidden
            className={cn('size-5 text-muted-foreground transition-transform', open && 'rotate-180')}
            strokeWidth={1.75}
          />
        </span>
      </button>
      <ul id={id} hidden={!open} className="mx-3 mb-3 divide-y divide-border rounded-[14px] bg-background">
        {lines.map((l) => (
          <li key={l.key} className="flex min-h-12 items-center px-4 py-2">
            <p className="flex min-w-0 flex-1 items-center justify-between gap-3">
              <span className="truncate text-[15px]">{l.text}</span>{' '}
              <Amount centavos={l.amountCentavos} currency={l.currency} className="font-semibold" />
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
