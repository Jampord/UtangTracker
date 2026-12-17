'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { LogOut } from 'lucide-react';
import { flashToast } from '@/components/flash';
import { Button } from '@/components/ui/button';
import { leaveGroupAction } from '@/features/members/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function LeaveGroupButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();

  async function leave() {
    if (!window.confirm(`Leave ${groupName}? You can rejoin later with the invite link.`)) return;
    setBusy(true);
    try {
      const result = await leaveGroupAction(groupId);
      if (!result.ok) {
        toast.error(result.error);
        setBusy(false);
        return;
      }
      flashToast(`You left ${groupName}`);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/');
    } catch {
      toast.error('Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="destructive" className="mx-auto" disabled={!hydrated || busy} onClick={leave}>
      <LogOut aria-hidden />
      Leave group
    </Button>
  );
}
