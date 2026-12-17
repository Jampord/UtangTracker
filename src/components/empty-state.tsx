import type { LucideIcon } from 'lucide-react';

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title?: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2.5 px-6 py-8 text-center">
      <span aria-hidden className="grid size-13 place-items-center rounded-full bg-background text-muted-foreground">
        <Icon className="size-6" strokeWidth={1.75} />
      </span>
      {title && <p className="text-[17px] font-semibold">{title}</p>}
      <p className="max-w-[30ch] text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}
