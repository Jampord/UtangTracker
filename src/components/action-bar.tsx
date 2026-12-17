import { cn } from '@/lib/utils';

/** Sticky bottom bar holding the screen's one primary action. */
export function ActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-10 -mx-4 mt-auto flex flex-col gap-2 bg-background px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] shadow-(--bar-shadow) sm:-mx-6 sm:px-6',
        className,
      )}
    >
      {children}
    </div>
  );
}
