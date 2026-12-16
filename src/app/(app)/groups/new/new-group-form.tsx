'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
      // router.push keeps this form mounted (hidden) under cacheComponents, so its
      // "Group name" field would still match label queries on the group page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/groups/${result.data.groupId}`);
    } catch {
      setError('Something went wrong. Try again.');
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl font-semibold">New group</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="group-name">Group name</Label>
            <Input
              id="group-name"
              maxLength={60}
              className="h-11"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11" disabled={!hydrated || submitting}>
            Create group
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
