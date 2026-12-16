'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <CardTitle className="text-xl font-semibold">Welcome to May Utang Ako?</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="name">What should friends call you?</Label>
            <Input
              id="name"
              autoComplete="given-name"
              maxLength={40}
              className="h-11"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11" disabled={busy}>Continue</Button>
        </form>
      </CardContent>
    </Card>
  );
}
