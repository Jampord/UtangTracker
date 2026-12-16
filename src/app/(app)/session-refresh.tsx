'use client';

import { useEffect } from 'react';
import { authClient } from '@/lib/auth/client';

// Server components cannot set cookies, so Better Auth's refreshed session
// cookie is dropped there. One client-side lookup per page load keeps it fresh.
export function SessionRefresh() {
  useEffect(() => {
    void authClient.getSession();
  }, []);
  return null;
}
