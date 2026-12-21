'use client';

import { createContext, useContext, useEffect, useState } from 'react';

type OfflineState = { offline: boolean; savedAt: Date | null };

const ONLINE: OfflineState = { offline: false, savedAt: null };

const OfflineContext = createContext<OfflineState>(ONLINE);

function readSavedAt(): Date | null {
  const raw = document.documentElement.dataset.savedAt;
  if (!raw) return null;
  const at = new Date(raw);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Offline means no connection, or a saved copy on screen. Coming back online on a saved copy, or on the offline page, reloads it. */
export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<OfflineState>(ONLINE);

  useEffect(() => {
    const savedAt = readSavedAt();
    const fallback = document.documentElement.dataset.offlineFallback !== undefined;
    function sync() {
      setState({ offline: !navigator.onLine || savedAt !== null, savedAt });
    }
    function goOnline() {
      if (savedAt || fallback) {
        location.reload();
        return;
      }
      sync();
    }
    sync();
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', sync);
    };
  }, []);

  return <OfflineContext value={state}>{children}</OfflineContext>;
}

export function useIsOffline(): boolean {
  return useContext(OfflineContext).offline;
}

export function useSavedAt(): Date | null {
  return useContext(OfflineContext).savedAt;
}
