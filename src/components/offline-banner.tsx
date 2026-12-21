'use client';

import { useEffect, useState } from 'react';
import { formatRelative } from '@/lib/dates';
import { useIsOffline, useSavedAt } from '@/lib/offline/offline-context';

function SavedAge({ savedAt }: { savedAt: Date }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return ` Saved ${formatRelative(savedAt, now)}.`;
}

export function OfflineBanner() {
  const offline = useIsOffline();
  const savedAt = useSavedAt();
  if (!offline) return null;
  return (
    <div role="status" className="bg-foreground px-4 py-1.5 text-center text-[13px] font-medium text-paper">
      You&apos;re offline. Changes need a connection.
      {savedAt && <SavedAge savedAt={savedAt} />}
    </div>
  );
}
