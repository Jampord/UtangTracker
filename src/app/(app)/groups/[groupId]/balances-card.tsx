import { Amount } from '@/components/amount';
import { Avatar } from '@/components/avatar';
import { SettledState } from '@/components/settled-state';
import type { GroupBalances } from '@/features/balances/service';
import { EveryoneBalances } from './everyone-balances';

type Line = {
  memberId: string;
  name: string;
  text: string;
  amountCentavos: number;
  currency: string;
  tone: 'owe' | 'owed';
};

export function BalancesCard({ balances }: { balances: GroupBalances }) {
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
        <div className="flex gap-2.5 px-4 pt-5 pb-4">
          <Avatar id={hero.memberId} name={hero.name} size={28} />
          <p className="flex min-w-0 flex-col">
            <span className="text-[15px] leading-7 font-semibold">{hero.text}</span>{' '}
            <Amount
              centavos={hero.amountCentavos}
              currency={hero.currency}
              tone={hero.tone}
              size="hero"
              className="mt-1 -ml-[38px]"
            />
          </p>
        </div>
      ) : (
        <SettledState />
      )}
      {rest.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {rest.map((line) => (
            <li
              key={`${line.memberId}-${line.currency}`}
              className="flex min-h-[52px] items-center gap-3 px-4 py-2"
            >
              <Avatar id={line.memberId} name={line.name} size={28} />
              <p className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <span className="truncate text-[15px]">{line.text}</span>{' '}
                <Amount centavos={line.amountCentavos} currency={line.currency} tone={line.tone} size="row" />
              </p>
            </li>
          ))}
        </ul>
      )}
      {everyone.length > 0 && <EveryoneBalances lines={everyone} />}
    </section>
  );
}
