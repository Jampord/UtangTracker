import { cn } from '@/lib/utils';

export function tintFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `tint-${h % 6}`;
}

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '?';
}

export function Avatar({ id, name, size = 36 }: { id: string; name: string; size?: 36 | 28 }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-(--a-bg) font-[650] text-(--a-fg)',
        tintFor(id),
        size === 36 ? 'size-9 text-sm' : 'size-7 text-[13px]',
      )}
    >
      {initialOf(name)}
    </span>
  );
}

export function GroupTile({ id, name, large = false }: { id: string; name: string; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center bg-(--a-bg) font-bold text-(--a-fg)',
        tintFor(id),
        large ? 'size-13 rounded-2xl text-xl' : 'size-[42px] rounded-[13px] text-base',
      )}
    >
      {initialOf(name)}
    </span>
  );
}
