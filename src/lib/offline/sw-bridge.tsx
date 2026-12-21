'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useIsOffline } from './offline-context';

const ENABLED = process.env.NODE_ENV === 'production';

function sameOriginLink(e: MouseEvent): URL | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
  if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
  const url = new URL(a.href);
  if (url.origin !== location.origin) return null;
  if (url.hash && url.pathname === location.pathname && url.search === location.search) return null;
  return url;
}

/**
 * Registers the service worker and asks it to save each page the app shows. In-app navigations
 * fetch data, not pages, so the worker never sees them load. While offline, links load the whole
 * page instead, so the worker can answer with a saved copy.
 */
export function SwBridge() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const offline = useIsOffline();

  useEffect(() => {
    if (!ENABLED || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!ENABLED || !offline) return;

    function onClick(e: MouseEvent) {
      const url = sameOriginLink(e);
      if (!url) return;
      e.preventDefault();
      e.stopPropagation();
      window.location.assign(url.href);
    }
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, [offline]);

  useEffect(() => {
    if (!ENABLED || !('serviceWorker' in navigator) || !navigator.onLine) return;
    const url = location.href;
    void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'save-page', url }));
  }, [pathname, search]);

  return null;
}
