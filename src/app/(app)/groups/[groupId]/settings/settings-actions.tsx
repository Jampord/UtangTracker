'use client';

import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import { ConfirmDialog, type ConfirmCopy } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { regenerateInviteAction } from '@/features/invites/actions';
import { removeMemberAction, unlinkMemberAction } from '@/features/members/actions';
import type { ActionResult } from '@/lib/action';
import { useHydrated } from '@/lib/use-hydrated';

function useConfirmedAction(copy: ConfirmCopy, run: () => Promise<ActionResult<null>>, done: string) {
  const hydrated = useHydrated();
  async function onConfirm() {
    try {
      const result = await run();
      if (result.ok) toast(done);
      else toast.error(result.error);
      return true;
    } catch {
      toast.error('Something went wrong. Try again.');
      return false;
    }
  }
  return { dialog: { ...copy, onConfirm }, disabled: !hydrated };
}

export function RegenerateInviteButton({ groupId }: { groupId: string }) {
  const { dialog, disabled } = useConfirmedAction(
    {
      title: 'Make a new invite link?',
      description: 'The old link will stop working.',
      actionLabel: 'Make new link',
    },
    () => regenerateInviteAction(groupId),
    'New invite link ready',
  );
  return (
    <ConfirmDialog
      {...dialog}
      trigger={
        <Button type="button" variant="outline" size="lg" className="w-full" disabled={disabled}>
          <RefreshCw aria-hidden strokeWidth={1.75} />
          Make a new invite link
        </Button>
      }
    />
  );
}

export function UnlinkButton({
  groupId,
  memberId,
  name,
}: {
  groupId: string;
  memberId: string;
  name: string;
}) {
  const { dialog, disabled } = useConfirmedAction(
    {
      title: `Unlink ${name}?`,
      description: `${name} becomes a placeholder again and can rejoin with the invite link.`,
      actionLabel: 'Unlink',
      destructive: true,
    },
    () => unlinkMemberAction(groupId, memberId),
    `${name} unlinked`,
  );
  return (
    <ConfirmDialog
      {...dialog}
      trigger={
        <Button type="button" variant="link" disabled={disabled}>
          Unlink
        </Button>
      }
    />
  );
}

export function RemoveButton({ groupId, memberId, name }: { groupId: string; memberId: string; name: string }) {
  const { dialog, disabled } = useConfirmedAction(
    {
      title: `Remove ${name} from the group?`,
      description: "Their past entries stay in the group's history.",
      actionLabel: 'Remove',
      destructive: true,
    },
    () => removeMemberAction(groupId, memberId),
    `Removed ${name}`,
  );
  return (
    <ConfirmDialog
      {...dialog}
      trigger={
        <Button type="button" variant="link" aria-label={`Remove ${name}`} className="text-owe" disabled={disabled}>
          Remove
        </Button>
      }
    />
  );
}
