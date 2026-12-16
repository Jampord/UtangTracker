import Link from 'next/link';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { getAppUrl } from '@/env';
import { AddPlaceholderForm } from './add-placeholder-form';
import { InviteCard } from './invite-card';

async function GroupContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  const inviteUrl = `${getAppUrl()}/join/${group.inviteToken}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 truncate text-xl font-semibold">{group.name}</h1>
        {group.viewer.role === 'admin' && (
          <Link
            href={`/groups/${group.id}/settings`}
            className="flex h-11 shrink-0 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Settings
          </Link>
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y">
            {group.members.map((m) => (
              <li key={m.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">
                  {m.isYou ? `${m.displayName} (you)` : m.displayName}
                </span>
                <span className="flex shrink-0 gap-2">
                  {m.role === 'admin' && <Badge>Admin</Badge>}
                  {m.isPlaceholder && <Badge variant="secondary">Not joined yet</Badge>}
                </span>
              </li>
            ))}
          </ul>
          <AddPlaceholderForm groupId={group.id} />
        </CardContent>
      </Card>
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
