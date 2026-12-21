'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { UserPlus } from 'lucide-react';
import { FieldError, IconInput } from '@/components/form-bits';
import { Button } from '@/components/ui/button';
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
      toast(`${name.trim()} added`);
      setName('');
    } catch {
      toast.error('Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="px-4 py-3" noValidate>
      <label htmlFor="placeholder-name" className="sr-only">Name</label>
      <div className="flex gap-2">
        <IconInput
          icon={UserPlus}
          id="placeholder-name"
          placeholder="Add someone"
          maxLength={40}
          className="h-11 flex-1"
          aria-invalid={error ? true : undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" variant="outline" size="sm" disabled={!hydrated || submitting}>
          Add
        </Button>
      </div>
      {error && <FieldError>{error}</FieldError>}
    </form>
  );
}
