'use client';

import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Segmented({
  options,
  value,
  onChange,
  label,
  icons,
  hideLabel = false,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  icons?: Partial<Record<string, LucideIcon>>;
  hideLabel?: boolean;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={cn('mb-2 text-[15px] font-semibold', hideLabel && 'sr-only')}>{label}</legend>
      <div className="flex gap-[3px] rounded-control border border-input bg-card p-[3px]">
        {options.map((option) => {
          const Icon = icons?.[option];
          return (
            <label
              key={option}
              className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-semibold text-muted-foreground has-checked:bg-mango has-checked:text-primary-foreground has-focus-visible:shadow-[0_0_0_2px_var(--ring)]"
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              {Icon && <Icon aria-hidden className="size-[15px]" strokeWidth={1.75} />}
              {option}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
