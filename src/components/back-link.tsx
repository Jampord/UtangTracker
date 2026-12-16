import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-1.5 flex h-11 w-fit max-w-full items-center gap-0.5 rounded-control pr-2 text-[15px] text-muted-foreground"
    >
      <ChevronLeft aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
      <span className="truncate">{label}</span>
    </Link>
  );
}
