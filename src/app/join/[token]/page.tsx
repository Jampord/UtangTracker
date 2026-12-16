import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { db } from '@/db/client';
import { resolveInvite } from '@/features/invites/service';
import { requireUser } from '@/lib/auth/session';
import { JoinForm } from './join-form';

async function JoinContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await requireUser({ next: `/join/${token}` });
  const invite = await resolveInvite(db, { token, userId: user.id });
  if (invite.status === 'member') redirect(`/groups/${invite.groupId}`);
  if (invite.status === 'invalid') {
    return (
      <Card className="w-full max-w-sm">
        <CardContent className="pt-4 text-center">
          <p>This invite link is no longer valid. Ask someone in the group for a new one.</p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card className="w-full max-w-sm">
      <CardContent className="flex flex-col gap-4 pt-4">
        <h1 className="text-xl font-semibold">Join {invite.groupName}</h1>
        <JoinForm token={token} placeholders={invite.placeholders} defaultName={user.name} />
      </CardContent>
    </Card>
  );
}

export default function JoinPage({ params }: PageProps<'/join/[token]'>) {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Suspense>
        <JoinContent params={params} />
      </Suspense>
    </main>
  );
}
