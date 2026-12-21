'use client';

export type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((l) => l());
}

// Registered when this module loads. The app layout imports it through InstallPromptCapture,
// so the event is caught on every app page, not only on home.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
}

export function subscribeInstallPrompt(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function hasInstallPrompt(): boolean {
  return deferred !== null;
}

export async function promptInstall() {
  const event = deferred;
  if (!event) return;
  await event.prompt();
  deferred = null;
  notify();
}
