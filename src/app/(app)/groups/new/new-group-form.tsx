'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ActionBar } from '@/components/action-bar';
import { flashToast } from '@/components/flash';
import { BackLink } from '@/components/back-link';
import { FieldError, FieldHelp } from '@/components/form-bits';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createGroupAction } from '@/features/groups/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function NewGroupForm() {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await createGroupAction(name);
      if (!result.ok) {
        setError(result.error);
        setSubmitting(false);
        return;
      }
      flashToast('Group created');
      // router.push keeps this form mounted (hidden) under cacheComponents, so its
      // "Group name" field would still match label queries on the group page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${result.data.groupId}`);
    } catch {
      toast.error('Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-6" noValidate>
      <div>
        <BackLink href="/" label="Groups" />
        <h1 className="text-[22px] leading-7 font-[650]">New group</h1>
      </div>
      <div>
        <Label htmlFor="group-name" className="mb-2">Group name</Label>
        <Input
          id="group-name"
          maxLength={60}
          aria-invalid={error ? true : undefined}
          aria-describedby="group-name-help"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {error && <FieldError>{error}</FieldError>}
        <FieldHelp id="group-name-help">You can add people and get the invite link next.</FieldHelp>
      </div>
      <ActionBar>
        <Button type="submit" className="w-full" disabled={!hydrated || submitting}>
          Create group
        </Button>
      </ActionBar>
    </form>
  );
}
