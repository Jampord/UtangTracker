'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient, NEXT_STORAGE_KEY, otpErrorMessage } from '@/lib/auth/client';
import { emailSchema } from '@/lib/validation';
import { safeNextPath } from '@/lib/safe-next';
import { useHydrated } from '@/lib/use-hydrated';

export function SignInForm() {
  const next = useSearchParams().get('next');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const hydrated = useHydrated();
  const busy = submitting || !hydrated;

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    localStorage.setItem(NEXT_STORAGE_KEY, safeNextPath(next));
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email: parsed.data,
      type: 'sign-in',
    });
    setBusy(false);
    if (sendError) {
      setError('Could not send the code. Try again in a moment.');
      return;
    }
    setEmail(parsed.data);
    setCode('');
    setStep('code');
  }

  async function resendCode() {
    setError(null);
    setNotice(null);
    setBusy(true);
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email,
      type: 'sign-in',
    });
    setBusy(false);
    if (sendError) {
      setError('Could not send the code. Try again in a moment.');
      return;
    }
    setCode('');
    setNotice('New code sent.');
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    const { error: signInError } = await authClient.signIn.emailOtp({ email, otp: code });
    if (signInError) {
      setBusy(false);
      setError(otpErrorMessage(signInError));
      return;
    }
    window.location.replace(safeNextPath(next));
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl font-semibold">May Utang Ako?</CardTitle>
        <CardDescription>Do I owe you?</CardDescription>
      </CardHeader>
      <CardContent>
        {step === 'email' ? (
          <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                className="h-11"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="h-11" disabled={busy}>Send code</Button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              We sent a 6-digit code to {email}. Type it below or tap the link in the email.
            </p>
            <div className="flex flex-col gap-2">
              <Label htmlFor="code">Code</Label>
              <Input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="h-11 text-center text-lg tracking-widest"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
            <Button type="submit" className="h-11" disabled={busy || code.length !== 6}>
              Sign in
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={resendCode}>
              Send a new code
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              onClick={() => {
                setError(null);
                setNotice(null);
                setStep('email');
              }}
            >
              Use a different email
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
