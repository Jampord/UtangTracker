'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FieldError, PAGE_COLUMN } from '@/components/form-bits';
import { Logo } from '@/components/logo';
import { authClient, NEXT_STORAGE_KEY, otpErrorMessage } from '@/lib/auth/client';
import { clearSavedPages } from '@/lib/offline/clear';
import { safeNextPath } from '@/lib/safe-next';

export default function VerifyPage() {
  const started = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(location.hash.slice(1));
    const email = params.get('email');
    const otp = params.get('otp');
    history.replaceState(null, '', location.pathname);
    const result =
      email && otp
        ? authClient.signIn.emailOtp({ email, otp })
        : Promise.resolve({ error: {} as { code?: string } });
    void result.then(async ({ error: signInError }) => {
      if (signInError) {
        setError(otpErrorMessage(signInError));
        return;
      }
      await clearSavedPages();
      const next = safeNextPath(localStorage.getItem(NEXT_STORAGE_KEY));
      localStorage.removeItem(NEXT_STORAGE_KEY);
      window.location.replace(next);
    });
  }, []);

  return (
    <main className={PAGE_COLUMN}>
      <div className="flex flex-1 flex-col items-center justify-center gap-[18px] pb-10 text-center">
        <Logo variant="hero" />
        {error ? (
          <>
            <FieldError>{error}</FieldError>
            <Link href="/sign-in" className="flex h-11 items-center font-semibold underline decoration-border underline-offset-3">
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <div aria-hidden className="h-1.5 w-40 overflow-hidden rounded-full bg-skeleton">
              <div className="h-full w-[55%] rounded-full bg-mango motion-safe:animate-pulse" />
            </div>
            <p role="status" className="text-muted-foreground">Signing you in…</p>
          </>
        )}
      </div>
    </main>
  );
}
