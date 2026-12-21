'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronRight, User } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { Avatar } from '@/components/avatar';
import { flashToast } from '@/components/flash';
import { FieldError, FieldHelp, IconInput } from '@/components/form-bits';
import { Panel } from '@/components/panel';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { claimPlaceholderAction, joinAsNewMemberAction } from '@/features/invites/actions';
import type { ActionResult } from '@/lib/action';
import { useIsOffline } from '@/lib/offline/offline-context';
import { useHydrated } from '@/lib/use-hydrated';

type Props = {
  token: string;
  groupName: string;
  placeholders: Array<{ id: string; displayName: string }>;
  defaultName: string;
  heading: React.ReactNode;
};

export function JoinForm({ token, groupName, placeholders, defaultName, heading }: Props) {
  const [showName, setShowName] = useState(false);
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();
  const offline = useIsOffline();
  const disabled = !hydrated || submitting;

  /** `underField` keeps a server error under the name field; picking a placeholder toasts it. */
  async function run(action: () => Promise<ActionResult<{ groupId: string }>>, underField = false) {
    setError(null);
    setSubmitting(true);
    try {
      const result = await action();
      if (!result.ok) {
        if (underField) setError(result.error);
        else toast.error(result.error);
        setSubmitting(false);
        return;
      }
      flashToast(`You joined ${groupName}`);
      // Full navigation: router.push leaves this route mounted under cacheComponents.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${result.data.groupId}`);
    } catch {
      toast.error('Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  if (showName) {
    return (
      <form
        className="flex flex-1 flex-col gap-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => joinAsNewMemberAction(token, name), true);
        }}
      >
        {heading}
        <div>
          <Label htmlFor="join-name" className="mb-2">Your name</Label>
          <IconInput
            icon={User}
            id="join-name"
            maxLength={40}
            aria-invalid={error ? true : undefined}
            aria-describedby="join-name-help"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
          <FieldHelp id="join-name-help">How you&apos;ll show up in this group.</FieldHelp>
        </div>
        <ActionBar>
          <Button type="submit" className="w-full" disabled={disabled}>
            Join
          </Button>
        </ActionBar>
      </form>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 pb-6">
      <div>
        {heading}
        {placeholders.length > 0 && <p className="mt-0.5 pl-[66px] text-muted-foreground">Which one is you?</p>}
      </div>
      {placeholders.length > 0 && (
        <Panel>
          {placeholders.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={disabled || offline}
              onClick={() => run(() => claimPlaceholderAction(token, p.id))}
              className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-background/60 disabled:cursor-default disabled:opacity-60"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar id={p.id} name={p.displayName} />
                <span className="truncate text-[17px] font-semibold">{p.displayName}</span>
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </Panel>
      )}
      <div className="flex justify-center">
        <Button type="button" variant="link" offlineOk disabled={disabled} onClick={() => setShowName(true)}>
          I&apos;m not on the list
        </Button>
      </div>
    </div>
  );
}
