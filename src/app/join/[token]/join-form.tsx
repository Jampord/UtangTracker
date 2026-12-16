'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { claimPlaceholderAction, joinAsNewMemberAction } from '@/features/invites/actions';
import type { ActionResult } from '@/lib/action';
import { useHydrated } from '@/lib/use-hydrated';

type Props = {
  token: string;
  placeholders: Array<{ id: string; displayName: string }>;
  defaultName: string;
};

export function JoinForm({ token, placeholders, defaultName }: Props) {
  const [showName, setShowName] = useState(false);
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();
  const disabled = !hydrated || submitting;

  async function run(action: () => Promise<ActionResult<{ groupId: string }>>) {
    setError(null);
    setSubmitting(true);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Full navigation: router.push leaves this route mounted under cacheComponents.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${result.data.groupId}`);
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {placeholders.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">Which one is you?</p>
          {placeholders.map((p) => (
            <Button
              key={p.id}
              type="button"
              variant="outline"
              className="h-12 justify-start text-base"
              disabled={disabled}
              onClick={() => run(() => claimPlaceholderAction(token, p.id))}
            >
              {p.displayName}
            </Button>
          ))}
        </div>
      )}
      {!showName ? (
        <Button
          type="button"
          variant="secondary"
          className="h-12"
          disabled={disabled}
          onClick={() => setShowName(true)}
        >
          I&apos;m not on the list
        </Button>
      ) : (
        <form
          className="flex flex-col gap-2 border-t pt-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => joinAsNewMemberAction(token, name));
          }}
        >
          <Label htmlFor="join-name">Your name</Label>
          <Input
            id="join-name"
            maxLength={40}
            className="h-11"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" className="h-12" disabled={disabled}>
            Join
          </Button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
