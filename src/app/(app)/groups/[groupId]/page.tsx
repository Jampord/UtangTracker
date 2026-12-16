import Link from 'next/link';
import { Suspense } from 'react';
import { Settings } from 'lucide-react';
import { BackLink } from '@/components/back-link';
import { PageSkeleton } from '@/components/page-skeleton';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { getAppUrl } from '@/env';
import { AddPlaceholderForm } from './add-placeholder-form';
import { InviteCard } from './invite-card';
import { MembersPanel } from './members-panel';

async function GroupContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const inviteUrl = `${getAppUrl()}/join/${group.inviteToken}`;
  const count = group.members.length;
  return (
    <div className="flex flex-1 flex-col gap-6 pb-6">
      <div>
        <BackLink href="/" label="Groups" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[22px] leading-7 font-[650] break-words">{group.name}</h1>
            <p className="mt-0.5 text-muted-foreground">{count === 1 ? '1 member' : `${count} members`}</p>
          </div>
          {group.viewer.role === 'admin' && (
            <Link
              href={`/groups/${group.id}/settings`}
              aria-label="Settings"
              className="-mt-2 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-control text-muted-foreground"
            >
              <Settings aria-hidden className="size-[22px]" strokeWidth={1.75} />
            </Link>
          )}
        </div>
      </div>
      <MembersPanel group={group}>
        <AddPlaceholderForm groupId={group.id} />
      </MembersPanel>
      <InviteCard url={inviteUrl} groupName={group.name} />
    </div>
  );
}

export default function GroupPage({ params }: PageProps<'/groups/[groupId]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GroupContent params={params} />
    </Suspense>
  );
}
