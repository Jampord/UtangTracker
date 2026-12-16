import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Avatar } from '@/components/avatar';
import { BackLink } from '@/components/back-link';
import { FieldHelp } from '@/components/form-bits';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel, Row } from '@/components/panel';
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
    <div className="flex flex-1 flex-col gap-6 pb-6">
      <div>
        <BackLink href={`/groups/${group.id}`} label={group.name} />
        <h1 className="text-[22px] leading-7 font-[650]">Group settings</h1>
      </div>
      <RenameForm groupId={group.id} currentName={group.name} />
      <Panel title="Invite link">
        <div className="p-4">
          <FieldHelp className="mt-0 mb-3">Making a new link stops the old one from working.</FieldHelp>
          <RegenerateInviteButton groupId={group.id} />
        </div>
      </Panel>
      {unlinkable.length > 0 && (
        <Panel title="Members">
          {unlinkable.map((m) => (
            <Row
              key={m.id}
              lead={<Avatar id={m.id} name={m.displayName} />}
              title={m.displayName}
              trailing={<UnlinkButton groupId={group.id} memberId={m.id} name={m.displayName} />}
            />
          ))}
        </Panel>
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
