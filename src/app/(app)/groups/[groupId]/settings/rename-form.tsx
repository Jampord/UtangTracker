'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { FieldError } from '@/components/form-bits';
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
    try {
      const result = await renameGroupAction(groupId, name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast('Group renamed');
    } catch {
      toast.error('Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Label htmlFor="rename-name" className="mb-2">Group name</Label>
      <div className="flex gap-2">
        <Input
          id="rename-name"
          maxLength={60}
          aria-invalid={error ? true : undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" variant="outline" size="lg" disabled={!hydrated || submitting}>
          Save
        </Button>
      </div>
      {error && <FieldError>{error}</FieldError>}
    </form>
  );
}
