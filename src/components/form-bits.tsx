import { CircleAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function FieldError({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <p role="alert" id={id} className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-[18px] font-medium text-owe">
      <CircleAlert aria-hidden className="mt-px size-[15px] shrink-0" strokeWidth={1.75} />
      <span>{children}</span>
    </p>
  );
}

export function FieldHelp({ children, id, className }: { children: React.ReactNode; id?: string; className?: string }) {
  return (
    <p id={id} className={cn('mt-1.5 text-[13px] leading-[18px] text-muted-foreground', className)}>
      {children}
    </p>
  );
}

/** A 48px input with a leading hint icon, styled like Input. */
export function IconInput({
  icon: Icon,
  className,
  ...props
}: React.ComponentProps<'input'> & { icon: LucideIcon }) {
  return (
    <div
      className={cn(
        'flex h-12 items-center gap-2.5 rounded-control border border-input bg-card px-3.5 has-[input:focus-visible]:border-ring has-[input:focus-visible]:shadow-[0_0_0_3px_var(--halo)] has-[input[aria-invalid=true]]:border-owe',
        className,
      )}
    >
      <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
      <input
        className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted-foreground focus-visible:shadow-none"
        {...props}
      />
    </div>
  );
}

/** Page column for screens outside the app shell (sign-in, verify, onboarding, join). */
export const PAGE_COLUMN = 'mx-auto flex w-full max-w-[30rem] flex-1 flex-col px-4 sm:px-6';
