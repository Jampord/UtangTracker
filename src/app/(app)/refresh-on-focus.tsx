'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

const MIN_INTERVAL_MS = 30_000;

export function RefreshOnFocus() {
  const router = useRouter();
  const last = useRef(0);

  useEffect(() => {
    last.current = Date.now();
    function maybeRefresh() {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - last.current < MIN_INTERVAL_MS) return;
      last.current = Date.now();
      router.refresh();
    }
    document.addEventListener('visibilitychange', maybeRefresh);
    window.addEventListener('online', maybeRefresh);
    return () => {
      document.removeEventListener('visibilitychange', maybeRefresh);
      window.removeEventListener('online', maybeRefresh);
    };
  }, [router]);

  return null;
}
