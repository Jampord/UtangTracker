'use client';

import { toast } from 'sonner';
import { LogOut } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { flashToast } from '@/components/flash';
import { Button } from '@/components/ui/button';
import { leaveGroupAction } from '@/features/members/actions';
import { useHydrated } from '@/lib/use-hydrated';

export function LeaveGroupButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const hydrated = useHydrated();

  async function leave() {
    try {
      const result = await leaveGroupAction(groupId);
      if (!result.ok) {
        toast.error(result.error);
        return true;
      }
      flashToast(`You left ${groupName}`);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/');
      return true;
    } catch {
      toast.error('Something went wrong. Try again.');
      return false;
    }
  }

  return (
    <ConfirmDialog
      trigger={
        <Button type="button" variant="destructive" className="mx-auto" disabled={!hydrated}>
          <LogOut aria-hidden />
          Leave group
        </Button>
      }
      title={`Leave ${groupName}?`}
      description="You can rejoin later with the invite link."
      actionLabel="Leave group"
      destructive
      onConfirm={leave}
    />
  );
}
