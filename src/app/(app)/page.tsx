import Link from 'next/link';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { db } from '@/db/client';
import { listGroupsForUser } from '@/features/groups/service';
import { requireUser } from '@/lib/auth/session';

async function GroupList() {
  const user = await requireUser();
  const groups = await listGroupsForUser(db, user.id);
  if (groups.length === 0) {
    return (
      <Card className="p-6 text-center text-muted-foreground">
        No groups yet. Create one and invite your friends.
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {groups.map((g) => (
        <li key={g.id}>
          <Link
            href={`/groups/${g.id}`}
            className="flex min-h-14 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm transition-colors hover:bg-muted"
          >
            <span className="truncate font-medium">{g.name}</span>
            <span className="shrink-0 text-sm text-muted-foreground">
              {g.memberCount === 1 ? '1 member' : `${g.memberCount} members`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Your groups</h1>
        <Link href="/groups/new" className={buttonVariants({ className: 'h-11' })}>
          New group
        </Link>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <GroupList />
      </Suspense>
    </div>
  );
}
