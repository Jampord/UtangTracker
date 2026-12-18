'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

const KEY = 'flash-toast';

/** Shows a toast on the next page, for writes that end in a full page load. */
export function flashToast(message: string, description?: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ message, description }));
  } catch {
    // Storage can be blocked; the toast is only a courtesy.
  }
}

export function FlashToast() {
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {
      return;
    }
    if (!raw) return;
    try {
      const { message, description } = JSON.parse(raw) as { message: string; description?: string };
      toast(message, description ? { description } : undefined);
    } catch {
      toast(raw);
    }
  }, []);
  return null;
}
