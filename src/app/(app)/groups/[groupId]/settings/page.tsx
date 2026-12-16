import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { loadGroupOrNotFound } from '@/features/groups/load';
import { requireUser } from '@/lib/auth/session';
import { RenameForm } from './rename-form';
import { RegenerateInviteButton, UnlinkButton } from './settings-actions';

async function SettingsContent({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser({ next: `/groups/${groupId}/settings` });
  const group = await loadGroupOrNotFound(user.id, groupId);
  if (group.viewer.role !== 'admin') notFound();
  const unlinkable = group.members.filter((m) => !m.isPlaceholder && m.role !== 'admin');
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Group settings</h1>
        <Link
          href={`/groups/${group.id}`}
          className="flex h-11 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Back
        </Link>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Rename group</CardTitle>
        </CardHeader>
        <CardContent>
          <RenameForm groupId={group.id} currentName={group.name} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Invite link</CardTitle>
        </CardHeader>
        <CardContent>
          <RegenerateInviteButton groupId={group.id} />
        </CardContent>
      </Card>
      {unlinkable.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {unlinkable.map((m) => (
                <li key={m.id} className="flex min-h-12 items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{m.displayName}</span>
                  <UnlinkButton groupId={group.id} memberId={m.id} name={m.displayName} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function SettingsPage({ params }: PageProps<'/groups/[groupId]/settings'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent params={params} />
    </Suspense>
  );
}
