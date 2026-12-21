import Link from 'next/link';
import { Suspense } from 'react';
import { Info, Plus, Users } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { Amount } from '@/components/amount';
import { Avatar, GroupTile } from '@/components/avatar';
import { EmptyState } from '@/components/empty-state';
import { PageSkeleton } from '@/components/page-skeleton';
import { Panel, Row } from '@/components/panel';
import { SingilButton } from '@/components/singil-button';
import { SettledState } from '@/components/settled-state';
import { buttonVariants } from '@/components/ui/button-variants';
import { db } from '@/db/client';
import { getHomeSummary, type Money } from '@/features/balances/service';
import { getHomeSingils } from '@/features/singil/service';
import { requireUser } from '@/lib/auth/session';
import { InstallCard } from './install-card';

type Line = { label: string; money: Money; tone: 'owe' | 'owed' };

function lines(owe: Money[], owed: Money[], owedLabel: string): Line[] {
  return [
    ...owed.map((money) => ({ label: owedLabel, money, tone: 'owed' as const })),
    ...owe.map((money) => ({ label: 'You owe', money, tone: 'owe' as const })),
  ];
}

function Position({ items }: { items: Line[] }) {
  if (items.length === 0) return <span className="text-[13px] text-muted-foreground">Settled up</span>;
  return (
    <span className="flex flex-col items-end gap-1">
      {items.map((l) => (
        <span key={`${l.label}-${l.money.currency}`} className="flex flex-col items-end">
          <span className="text-[13px] text-muted-foreground">{l.label}</span>{' '}
          <Amount
            centavos={l.money.amountCentavos}
            currency={l.money.currency}
            tone={l.tone}
            className="text-[15px] font-semibold"
          />
        </span>
      ))}
    </span>
  );
}

async function Summary() {
  const user = await requireUser();
  const [{ groups, friends }, singils] = await Promise.all([getHomeSummary(db, user.id), getHomeSingils(db, user.id)]);
  if (groups.length === 0) {
    return (
      <Panel>
        <EmptyState icon={Users} text="No groups yet. Create one and invite your friends." />
      </Panel>
    );
  }
  const allSettled = groups.every((g) => g.youOwe.length === 0 && g.owedToYou.length === 0);
  return (
    <>
      {allSettled && (
        <div className="rounded-panel bg-card">
          <SettledState />
        </div>
      )}
      <Panel>
        {groups.map((g) => (
          <Row
            key={g.id}
            href={`/groups/${g.id}`}
            lead={<GroupTile id={g.id} name={g.name} />}
            title={<span className="text-[17px]">{g.name}</span>}
            subtitle={
              <>
                {g.memberCount === 1 ? '1 member' : `${g.memberCount} members`}
                {g.waitingCount > 0 && (
                  <span className="mt-1 block w-fit rounded-full bg-foreground px-2.5 py-0.5 text-[13px] font-medium text-background">
                    {g.waitingCount} waiting for you
                  </span>
                )}
              </>
            }
            trailing={<Position items={lines(g.youOwe, g.owedToYou, "You're owed")} />}
          />
        ))}
      </Panel>
      {friends.length > 0 && (
        <section>
          <h2 className="mb-2.5 px-1 text-[17px] leading-6 font-semibold">Friends</h2>
          <div className="overflow-hidden rounded-panel bg-card">
            <div className="divide-y divide-border">
              {friends.map((f) => (
                <Row
                  key={f.userId}
                  lead={<Avatar id={f.userId} name={f.name} />}
                  title={f.name}
                  trailing={
                    <>
                      {singils.get(f.userId) && <SingilButton singils={singils.get(f.userId)!} />}
                      <Position items={lines(f.youOwe, f.owesYou, 'Owes you')} />
                    </>
                  }
                />
              ))}
            </div>
            <p className="flex items-start gap-1.5 px-4 pt-1 pb-3.5 text-[13px] text-muted-foreground">
              <Info aria-hidden className="mt-px size-[15px] shrink-0" strokeWidth={1.75} />
              Totals across your groups. Settle up inside each group.
            </p>
          </div>
        </section>
      )}
    </>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <h1 className="text-[22px] leading-7 font-[650]">Your groups</h1>
      <InstallCard />
      <Suspense fallback={<PageSkeleton />}>
        <Summary />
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
