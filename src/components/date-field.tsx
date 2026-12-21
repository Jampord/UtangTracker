'use client';

import { useRef } from 'react';
import { Calendar, X } from 'lucide-react';
import { formatShortDate, todayInManila } from '@/lib/dates';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  /** ISO yyyy-mm-dd, or '' for none. */
  value: string;
  onChange: (iso: string) => void;
  onBlur?: () => void;
  clearable?: boolean;
  clearLabel?: string;
  invalid?: boolean;
  /** Id of the error text under the field. */
  describedBy?: string;
};

/**
 * A field drawn by the app, with the phone's own date input laid invisibly over it so a tap
 * still opens the native picker.
 */
export function DateField({ id, value, onChange, onBlur, clearable, clearLabel = 'Clear date', invalid, describedBy }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={cn(
        'relative flex h-12 items-center gap-2.5 rounded-control border border-input bg-card px-3.5 text-[17px] focus-within:border-ring focus-within:shadow-[0_0_0_3px_var(--halo)]',
        invalid && 'border-owe',
      )}
    >
      <Calendar aria-hidden className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <span className={cn('min-w-0 flex-1 truncate', !value && 'text-muted-foreground')}>
        {value ? formatShortDate(value, todayInManila()) : 'None'}
      </span>
      <input
        ref={input}
        id={id}
        type="date"
        value={value}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onClick={() => {
          try {
            input.current?.showPicker?.();
          } catch {
            // Some browsers refuse when the picker can't open from here; the tap still works.
          }
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
      {clearable && value && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
          className="relative z-10 -mr-2.5 flex size-11 shrink-0 items-center justify-center rounded-control text-muted-foreground outline-none focus-visible:shadow-[0_0_0_3px_var(--halo)]"
        >
          <X aria-hidden className="size-5" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}
