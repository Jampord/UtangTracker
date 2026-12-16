'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { renameGroupAction } from '@/features/groups/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function RenameForm({ groupId, currentName }: { groupId: string; currentName: string }) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const result = await renameGroupAction(groupId, name);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast('Group renamed');
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2" noValidate>
      <Label htmlFor="rename-name">Group name</Label>
      <div className="flex gap-2">
        <Input
          id="rename-name"
          maxLength={60}
          className="h-11"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" className="h-11" disabled={!hydrated || submitting}>
          Save
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
