'use client';

import { useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const DISMISSED_KEY = 'install-card-dismissed';

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    listeners.forEach((l) => l());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

type Mode = 'hidden' | 'ios' | 'prompt';

function readMode(): Mode {
  if (localStorage.getItem(DISMISSED_KEY) === '1') return 'hidden';
  if (window.matchMedia('(display-mode: standalone)').matches) return 'hidden';
  if ((navigator as Navigator & { standalone?: boolean }).standalone) return 'hidden';
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua) && !/CriOS|FxiOS/.test(ua)) return 'ios';
  return deferred ? 'prompt' : 'hidden';
}

export function InstallCard() {
  const [dismissed, setDismissed] = useState(false);
  const mode = useSyncExternalStore<Mode>(subscribe, readMode, () => 'hidden');
  if (dismissed || mode === 'hidden') return null;

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, '1');
    setDismissed(true);
  }

  return (
    <div className="flex flex-col gap-3 rounded-panel bg-card p-4">
      <div className="flex items-start gap-3">
        <Image src="/icons/icon-192.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">Add May Utang Ako? to your home screen</p>
          <p className="mt-0.5 text-[15px] leading-[22px] text-muted-foreground">
            {mode === 'ios' ? 'Tap Share, then Add to Home Screen.' : 'Open it like an app, even on a slow connection.'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Not now"
          onClick={dismiss}
          className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center text-muted-foreground"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {mode === 'prompt' && (
        <Button
          className="self-start"
          onClick={async () => {
            await deferred?.prompt();
            deferred = null;
            listeners.forEach((l) => l());
          }}
        >
          Install app
        </Button>
      )}
    </div>
  );
}
