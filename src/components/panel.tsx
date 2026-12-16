import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const body = (
    <div className={cn('divide-y divide-border overflow-hidden rounded-panel bg-card', className)}>{children}</div>
  );
  if (!title) return body;
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-[17px] leading-6 font-semibold">{title}</h2>
        {action}
      </div>
      {body}
    </section>
  );
}

export function Row({
  lead,
  title,
  subtitle,
  trailing,
  href,
  className,
}: {
  lead?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  className?: string;
}) {
  const cls = cn('flex min-h-[60px] items-center justify-between gap-3 px-4 py-2.5', className);
  const content = (
    <>
      <div className="flex min-w-0 items-center gap-3">
        {lead}
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold">{title}</div>
          {subtitle && <div className="text-[13px] leading-[18px] text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {(trailing || href) && (
        <div className="flex shrink-0 items-center gap-2 text-right">
          {trailing}
          {href && <ChevronRight aria-hidden className="size-4 text-muted-foreground" />}
        </div>
      )}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={cn(cls, 'transition-colors hover:bg-background/60')}>
        {content}
      </Link>
    );
  }
  return <div className={cls}>{content}</div>;
}
