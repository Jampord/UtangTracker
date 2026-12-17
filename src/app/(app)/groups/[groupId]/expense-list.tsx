import { Receipt } from 'lucide-react';
import { Amount } from '@/components/amount';
import { DateTile } from '@/components/date-tile';
import { EmptyState } from '@/components/empty-state';
import { Row } from '@/components/panel';
import type { ExpenseListItem } from '@/features/expenses/service';
import { formatMoney } from '@/lib/money';

function Share({ share, currency }: { share: ExpenseListItem['viewerShare']; currency: string }) {
  if (share.kind === 'none') return <span className="text-[13px] text-muted-foreground">Not involved</span>;
  return (
    <span className="flex flex-col items-end">
      <span className="text-[13px] text-muted-foreground">
        {share.kind === 'lent' ? 'You lent' : 'You owe'}
      </span>{' '}
      <Amount
        centavos={share.amountCentavos}
        currency={currency}
        tone={share.kind === 'lent' ? 'owed' : 'owe'}
        className="text-[15px] font-semibold"
      />
    </span>
  );
}

/** Rows for an expenses panel. */
export function ExpenseRows({ groupId, items }: { groupId: string; items: ExpenseListItem[] }) {
  return items.map((e) => (
    <Row
      key={e.id}
      href={`/groups/${groupId}/expenses/${e.id}`}
      lead={<DateTile iso={e.occurredOn} />}
      title={e.description}
      subtitle={
        <span className="tabular-nums">{`${e.payerName} paid ${formatMoney(e.totalCentavos, e.currency)}`}</span>
      }
      trailing={<Share share={e.viewerShare} currency={e.currency} />}
    />
  ));
}

export function NoExpenses() {
  return <EmptyState icon={Receipt} text="No expenses yet. Add the first one." />;
}
