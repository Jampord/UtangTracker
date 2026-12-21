'use client';

import { toast } from 'sonner';
import { buttonVariants } from '@/components/ui/button-variants';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Singil } from '@/features/singil/service';
import { cn } from '@/lib/utils';

const buttonClass = cn(
  buttonVariants({ variant: 'secondary', size: 'lg' }),
  'h-12 shrink-0 flex-col gap-0 px-3.5 leading-tight',
);

async function share(text: string) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Reminder copied. Paste it in Messenger.');
  } catch {
    toast.error('Could not copy the reminder');
  }
}

function Label() {
  return (
    <>
      <span>Singil</span>{' '}
      <span className="text-[13px] font-normal text-muted-foreground">Send reminder</span>
    </>
  );
}

export function SingilButton({ singils }: { singils: Singil[] }) {
  const first = singils[0];
  if (!first) return null;
  const label = `Singil: send reminder to ${first.name}`;
  if (singils.length === 1) {
    return (
      <button type="button" aria-label={label} className={buttonClass} onClick={() => share(first.text)}>
        <Label />
      </button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={label} className={buttonClass}>
        <Label />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[260px] rounded-2xl p-2 shadow-(--float) ring-0">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 pt-2 pb-1 text-[13px] font-normal">Remind {first.name} about</DropdownMenuLabel>
          {singils.map((s) => (
            <DropdownMenuItem
              key={s.groupId}
              className="h-11 rounded-[10px] px-3 text-[15px] font-medium"
              onClick={() => share(s.text)}
            >
              {s.groupName}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
