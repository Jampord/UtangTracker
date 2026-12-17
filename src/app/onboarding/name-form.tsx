'use client';

import { useState } from 'react';
import { User } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { FieldError, FieldHelp, IconInput } from '@/components/form-bits';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth/client';
import { safeNextPath } from '@/lib/safe-next';
import { displayNameSchema } from '@/lib/validation';
import { useHydrated } from '@/lib/use-hydrated';

export function NameForm({ next }: { next: string }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setBusy] = useState(false);
  const hydrated = useHydrated();
  const busy = submitting || !hydrated;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setError('Enter a name between 1 and 40 characters.');
      return;
    }
    setBusy(true);
    const { error: updateError } = await authClient.updateUser({ name: parsed.data });
    if (updateError) {
      setBusy(false);
      setError('Could not save your name. Try again.');
      return;
    }
    window.location.replace(safeNextPath(next));
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col" noValidate>
      <div className="flex flex-1 flex-col gap-7 pt-14 pb-10">
        <h1 className="flex flex-col items-start gap-2 text-[22px] leading-7 font-[650]">
          Welcome to
          <Logo variant="hero" />
        </h1>
        <div>
          <Label htmlFor="name" className="mb-2">What should friends call you?</Label>
          <IconInput
            icon={User}
            id="name"
            autoComplete="given-name"
            maxLength={40}
            aria-invalid={error ? true : undefined}
            aria-describedby="name-help"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
          <FieldHelp id="name-help">This is how your name shows up in groups.</FieldHelp>
        </div>
      </div>
      <ActionBar>
        <Button type="submit" className="w-full" disabled={busy}>Continue</Button>
      </ActionBar>
    </form>
  );
}
