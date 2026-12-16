'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { authClient, NEXT_STORAGE_KEY, otpErrorMessage } from '@/lib/auth/client';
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
    void result.then(({ error: signInError }) => {
      if (signInError) {
        setError(otpErrorMessage(signInError));
        return;
      }
      const next = safeNextPath(localStorage.getItem(NEXT_STORAGE_KEY));
      localStorage.removeItem(NEXT_STORAGE_KEY);
      window.location.replace(next);
    });
  }, []);

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-semibold">May Utang Ako?</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 text-center">
          {error ? (
            <>
              <p role="alert" className="text-sm text-destructive">{error}</p>
              <Link href="/sign-in" className="text-sm text-primary underline-offset-4 hover:underline">
                Back to sign in
              </Link>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Signing you in…</p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
