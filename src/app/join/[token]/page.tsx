import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Link2Off } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { GroupTile } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { PAGE_COLUMN } from '@/components/form-bits';
import { Logo } from '@/components/logo';
import { Panel } from '@/components/panel';
import { PageSkeleton } from '@/components/page-skeleton';
import { buttonVariants } from '@/components/ui/button-variants';
import { db } from '@/db/client';
import { getInvitePreview, resolveInvite } from '@/features/invites/service';
import { requireUser } from '@/lib/auth/session';
import { JoinForm } from './join-form';

export async function generateMetadata({ params }: PageProps<'/join/[token]'>): Promise<Metadata> {
  const { token } = await params;
  const preview = await getInvitePreview(db, token);
  if (!preview) return {};
  const title = `Join ${preview.groupName} on May Utang Ako?`;
  const description = `${preview.memberCount} ${preview.memberCount === 1 ? 'member already tracks' : 'members already track'} who owes what here.`;
  return { title: { absolute: title }, description, openGraph: { title, description } };
}

// The preview metadata reads the database on every request (a revoked link must stop previewing).
async function DynamicMarker() {
  await connection();
  return null;
}

async function JoinContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await requireUser({ next: `/join/${token}` });
  const invite = await resolveInvite(db, { token, userId: user.id });
  if (invite.status === 'member') redirect(`/groups/${invite.groupId}`);
  if (invite.status === 'invalid') {
    return (
      <>
        <Panel className="mt-10">
          <EmptyState
            icon={Link2Off}
            title="This link doesn't work anymore"
            text="This invite link is no longer valid. Ask someone in the group for a new one."
          />
        </Panel>
        <ActionBar>
          <Link href="/" className={buttonVariants({ className: 'w-full' })}>
            Go to your groups
          </Link>
        </ActionBar>
      </>
    );
  }
  return (
    <JoinForm
      token={token}
      groupName={invite.groupName}
      placeholders={invite.placeholders}
      defaultName={user.name}
      heading={
        <div className="flex items-center gap-3.5">
          <GroupTile id={invite.groupId} name={invite.groupName} large />
          <h1 className="min-w-0 text-[22px] leading-7 font-[650] break-words">Join {invite.groupName}</h1>
        </div>
      }
    />
  );
}

export default function JoinPage({ params }: PageProps<'/join/[token]'>) {
  return (
    <main className={`${PAGE_COLUMN} gap-6 pt-7`}>
      <div className="flex justify-center">
        <Logo />
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <JoinContent params={params} />
      </Suspense>
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
    </main>
  );
}
