'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { addPlaceholderAction } from '@/features/members/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function AddPlaceholderForm({ groupId }: { groupId: string }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const hydrated = useHydrated();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await addPlaceholderAction(groupId, name);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setName('');
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 border-t pt-4" noValidate>
      <Label htmlFor="placeholder-name">Name</Label>
      <div className="flex gap-2">
        <Input
          id="placeholder-name"
          placeholder="Add someone"
          maxLength={40}
          className="h-11"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" className="h-11" disabled={!hydrated || submitting}>
          Add
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
