'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { regenerateInviteAction } from '@/features/invites/actions';
import { removeMemberAction, unlinkMemberAction } from '@/features/members/actions';
import type { ActionResult } from '@/lib/action';
import { useHydrated } from '@/lib/use-hydrated';

function useConfirmedAction(confirmText: string, run: () => Promise<ActionResult<null>>, done: string) {
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  async function onClick() {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const result = await run();
      if (result.ok) toast(done);
      else toast.error(result.error);
    } catch {
      toast.error('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return { onClick, disabled: !hydrated || busy };
}

export function RegenerateInviteButton({ groupId }: { groupId: string }) {
  const props = useConfirmedAction(
    'The old link will stop working.',
    () => regenerateInviteAction(groupId),
    'New invite link ready',
  );
  return (
    <Button type="button" variant="outline" size="lg" className="w-full" {...props}>
      <RefreshCw aria-hidden strokeWidth={1.75} />
      Make a new invite link
    </Button>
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
  const props = useConfirmedAction(
    `${name} becomes a placeholder again and can rejoin with the invite link.`,
    () => unlinkMemberAction(groupId, memberId),
    `${name} unlinked`,
  );
  return (
    <Button type="button" variant="link" {...props}>
      Unlink
    </Button>
  );
}

export function RemoveButton({ groupId, memberId, name }: { groupId: string; memberId: string; name: string }) {
  const props = useConfirmedAction(
    `Remove ${name} from the group?`,
    () => removeMemberAction(groupId, memberId),
    `Removed ${name}`,
  );
  return (
    <Button type="button" variant="link" aria-label={`Remove ${name}`} className="text-owe" {...props}>
      Remove
    </Button>
  );
}
