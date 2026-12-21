'use client';

import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authClient } from '@/lib/auth/client';
import { clearSavedPages } from '@/lib/offline/clear';
import { useIsOffline } from '@/lib/offline/offline-context';
import { useHydrated } from '@/lib/use-hydrated';

const THEMES = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
] as const;

function Initial({ name }: { name: string }) {
  return (
    <span aria-hidden className="grid size-9 place-items-center rounded-full bg-foreground text-sm font-[650] text-background">
      {Array.from(name.trim())[0]?.toUpperCase() ?? '?'}
    </span>
  );
}

export function AccountMenu({ name, email }: { name: string; email: string }) {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();
  const offline = useIsOffline();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account"
        disabled={!hydrated}
        className="-mr-1.5 grid size-11 cursor-pointer place-items-center rounded-full"
      >
        <Initial name={name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[276px] rounded-2xl p-2 shadow-(--float) ring-0">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <Initial name={name} />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{name}</p>
            <p className="truncate text-[13px] text-muted-foreground">{email}</p>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-3 pt-2 pb-1 text-[13px] font-normal">Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? 'system'} onValueChange={(v) => setTheme(String(v))}>
            {THEMES.map(({ value, label, icon: Icon }) => (
              <DropdownMenuRadioItem key={value} value={value} className="h-11 gap-2.5 rounded-[10px] px-3 text-[15px] font-medium">
                <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="h-11 gap-2.5 rounded-[10px] px-3 text-[15px] font-medium"
          disabled={offline}
          onClick={async () => {
            await clearSavedPages();
            try {
              const { error } = await authClient.signOut();
              if (error) throw error;
              window.location.replace('/sign-in');
            } catch {
              toast.error("Couldn't sign out. Check your connection and try again.");
            }
          }}
        >
          <LogOut aria-hidden className="size-5" strokeWidth={1.75} />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
