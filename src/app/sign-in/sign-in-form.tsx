'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Mail, RefreshCw } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { FieldError, FieldHelp, IconInput } from '@/components/form-bits';
import { Logo } from '@/components/logo';
import { WhoMe } from '@/components/who-me';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient, NEXT_STORAGE_KEY, otpErrorMessage } from '@/lib/auth/client';
import { clearSavedPages } from '@/lib/offline/clear';
import { emailSchema } from '@/lib/validation';
import { safeNextPath } from '@/lib/safe-next';
import { useHydrated } from '@/lib/use-hydrated';

// `next` is read from the address bar when needed, so the form needs no search-params
// access during render and can be part of the prerendered page.
function nextParam(): string | null {
  return new URLSearchParams(window.location.search).get('next');
}

export function SignInForm() {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const hydrated = useHydrated();
  const busy = submitting || !hydrated;

  // Reaching sign-in means nobody is signed in here, so nothing saved should stay readable.
  useEffect(() => {
    void clearSavedPages();
  }, []);

  // Keep anything typed before the page finished loading.
  useEffect(() => {
    const typedEmail = emailRef.current?.value;
    if (typedEmail) setEmail(typedEmail);
    const typedCode = codeRef.current?.value.replace(/\D/g, '');
    if (typedCode) setCode(typedCode);
  }, []);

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
    localStorage.setItem(NEXT_STORAGE_KEY, safeNextPath(nextParam()));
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

  function useDifferentEmail() {
    setError(null);
    setNotice(null);
    setStep('email');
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
    await clearSavedPages();
    window.location.replace(safeNextPath(nextParam()));
  }

  return step === 'email' ? (
    <form onSubmit={sendCode} className="flex flex-1 flex-col" noValidate>
      <div className="flex flex-1 flex-col justify-center gap-6 pt-6 pb-10">
        <div className="text-center">
          <WhoMe />
          <div className="mt-0.5 flex justify-center">
            <Logo variant="hero" />
          </div>
          <p className="mt-1.5 text-[17px] text-muted-foreground">Do I owe you?</p>
        </div>
        <div>
          <Label htmlFor="email" className="mb-2">Email</Label>
          <IconInput
            icon={Mail}
            ref={emailRef}
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-invalid={error ? true : undefined}
            aria-describedby="email-help"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
          <FieldHelp id="email-help">We&apos;ll email you a code. No password needed.</FieldHelp>
        </div>
      </div>
      <ActionBar>
        <Button type="submit" className="w-full" disabled={busy}>Send code</Button>
      </ActionBar>
    </form>
  ) : (
    <form onSubmit={submitCode} className="flex flex-1 flex-col">
      <button type="button" onClick={useDifferentEmail} className="-ml-1.5 flex h-11 w-fit items-center gap-0.5 rounded-control pr-2 text-[15px] text-muted-foreground">
        <ChevronLeft aria-hidden className="size-5" strokeWidth={1.75} />
        Email
      </button>
      <div className="flex flex-1 flex-col gap-6 pt-4 pb-10">
        <h1 className="text-[22px] leading-7 font-[650]">Check your email</h1>
        <div>
          <p className="mb-4 text-muted-foreground">
            We sent a 6-digit code to <b className="font-semibold text-foreground">{email}</b>. Type it below or tap the link in the email.
          </p>
          <Label htmlFor="code" className="mb-2">Code</Label>
          <Input
            ref={codeRef}
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-invalid={error ? true : undefined}
            className="h-[58px] text-center text-[26px] font-semibold tracking-[0.4em] tabular-nums"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          {error && <FieldError>{error}</FieldError>}
          {notice && <p role="status" className="mt-1.5 text-[13px] text-muted-foreground">{notice}</p>}
        </div>
        <div className="flex flex-wrap justify-between gap-x-4">
          <Button type="button" variant="link" disabled={busy} onClick={resendCode}>
            <RefreshCw aria-hidden strokeWidth={1.75} />
            Send a new code
          </Button>
          <Button type="button" variant="link" offlineOk onClick={useDifferentEmail}>
            Use a different email
          </Button>
        </div>
      </div>
      <ActionBar>
        <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
          Sign in
        </Button>
      </ActionBar>
    </form>
  );
}
