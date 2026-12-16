import Link from 'next/link';
import { Suspense } from 'react';
import { Plus, Users } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { GroupTile } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel, Row } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db/client';
import { listGroupsForUser } from '@/features/groups/service';
import { requireUser } from '@/lib/auth/session';

async function GroupList() {
  const user = await requireUser();
  const groups = await listGroupsForUser(db, user.id);
  if (groups.length === 0) {
    return (
      <Panel>
        <EmptyState icon={Users} text="No groups yet. Create one and invite your friends." />
      </Panel>
    );
  }
  return (
    <Panel>
      {groups.map((g) => (
        <Row
          key={g.id}
          href={`/groups/${g.id}`}
          lead={<GroupTile id={g.id} name={g.name} />}
          title={<span className="text-[17px]">{g.name}</span>}
          subtitle={g.memberCount === 1 ? '1 member' : `${g.memberCount} members`}
        />
      ))}
    </Panel>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <h1 className="text-[22px] leading-7 font-[650]">Your groups</h1>
      <Suspense fallback={<PageSkeleton />}>
        <GroupList />
      </Suspense>
      <ActionBar>
        <Link href="/groups/new" className={buttonVariants({ className: 'w-full' })}>
          <Plus aria-hidden />
          New group
        </Link>
      </ActionBar>
    </div>
  );
}
