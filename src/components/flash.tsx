'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

const KEY = 'flash-toast';

/** Shows a toast on the next page, for writes that end in a full page load. */
export function flashToast(message: string) {
  try {
    sessionStorage.setItem(KEY, message);
  } catch {
    // Storage can be blocked; the toast is only a courtesy.
  }
}

export function FlashToast() {
  useEffect(() => {
    let message: string | null = null;
    try {
      message = sessionStorage.getItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {
      return;
    }
    if (message) toast(message);
  }, []);
  return null;
}
