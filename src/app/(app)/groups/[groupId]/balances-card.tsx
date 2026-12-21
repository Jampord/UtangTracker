import Link from 'next/link';
import { Clock } from 'lucide-react';
import { Amount } from '@/components/amount';
import { Avatar } from '@/components/avatar';
import { SingilButton } from '@/components/singil-button';
import { SettledState } from '@/components/settled-state';
import { buttonVariants } from '@/components/ui/button-variants';
import type { GroupBalances, Payable } from '@/features/balances/service';
import type { Singil } from '@/features/singil/service';
import { formatMoney } from '@/lib/money';
import { EveryoneBalances } from './everyone-balances';

type Line = {
  memberId: string;
  name: string;
  text: string;
  amountCentavos: number;
  currency: string;
  tone: 'owe' | 'owed';
};

export function BalancesCard({
  groupId,
  balances,
  payables,
  singils,
}: {
  groupId: string;
  balances: GroupBalances;
  payables: Payable[];
  singils: Map<string, Singil>;
}) {
  /** Pay / Record payment, only while there is still room under what is owed. */
  const payLink = (line: Line) => {
    const direction = line.tone === 'owe' ? 'pay' : 'receive';
    const payable = payables.find((p) => p.memberId === line.memberId && p.direction === direction);
    const singil = line.tone === 'owed' ? singils.get(line.memberId) : undefined;
    if (!payable && !singil) return null;
    return (
      <span className={singil ? 'flex basis-full items-center gap-2 pl-[38px]' : 'flex shrink-0 items-center gap-2'}>
        {singil && <SingilButton singils={[singil]} />}
        {payable && (
          <Link
            href={`/groups/${groupId}/payments/new?with=${line.memberId}`}
            className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'shrink-0' })}
          >
            {direction === 'pay' ? 'Pay' : 'Record payment'}
          </Link>
        )}
      </span>
    );
  };

  const lines: Line[] = [
    ...balances.viewer.owed.map((b) => ({ ...b, text: `${b.name} owes you`, tone: 'owed' as const })),
    ...balances.viewer.owes.map((b) => ({ ...b, text: `You owe ${b.name}`, tone: 'owe' as const })),
  ].sort((a, b) => b.amountCentavos - a.amountCentavos);
  const [hero, ...rest] = lines;
  const everyone = balances.everyone.map((p) => ({
    key: `${p.debtor.id}-${p.creditor.id}-${p.currency}`,
    text: `${p.debtor.name} owes ${p.creditor.name}`,
    amountCentavos: p.amountCentavos,
    currency: p.currency,
  }));

  return (
    <section aria-labelledby="balances-heading" className="overflow-hidden rounded-panel bg-card">
      <h2 id="balances-heading" className="sr-only">
        Balances
      </h2>
      {hero ? (
        <div className="flex flex-wrap items-start gap-2.5 px-4 pt-5 pb-4">
          <Avatar id={hero.memberId} name={hero.name} size={28} />
          <p className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] leading-7 font-semibold">{hero.text}</span>{' '}
            <Amount
              centavos={hero.amountCentavos}
              currency={hero.currency}
              tone={hero.tone}
              size="hero"
              className="mt-1 -ml-[38px]"
            />
          </p>
          {payLink(hero)}
        </div>
      ) : (
        <SettledState />
      )}
      {rest.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {rest.map((line) => (
            <li
              key={`${line.memberId}-${line.currency}`}
              className="flex min-h-[52px] flex-wrap items-center gap-3 px-4 py-2"
            >
              <Avatar id={line.memberId} name={line.name} size={28} />
              <p className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <span className="truncate text-[15px]">{line.text}</span>{' '}
                <Amount centavos={line.amountCentavos} currency={line.currency} tone={line.tone} size="row" />
              </p>
              {payLink(line)}
            </li>
          ))}
        </ul>
      )}
      {balances.viewer.pendingOut.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {balances.viewer.pendingOut.map((p) => (
            <li key={p.paymentId} className="flex min-h-[48px] items-center gap-2 px-4 py-2 text-[15px] text-muted-foreground">
              <Clock aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
              <span className="tabular-nums">{`${formatMoney(p.amountCentavos, p.currency)} waiting for ${p.toName} to confirm`}</span>
            </li>
          ))}
        </ul>
      )}
      {everyone.length > 0 && <EveryoneBalances lines={everyone} />}
    </section>
  );
}
