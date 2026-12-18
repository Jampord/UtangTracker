import { Amount } from '@/components/amount';
import { EventIcon, type EventKind } from '@/components/event-icon';
import { Row } from '@/components/panel';
import type { PaymentListItem } from '@/features/payments/service';
import { formatRelative } from '@/lib/dates';
import { cn } from '@/lib/utils';

type Look = { icon: EventKind; label: string; tone: string; counts: boolean };

function look(item: PaymentListItem, viewerName: string): Look {
  if (item.status === 'pending') {
    return {
      icon: 'payment',
      label: item.toName === viewerName ? 'Waiting for you' : `Waiting for ${item.toName} to confirm`,
      tone: 'text-muted-foreground',
      counts: true,
    };
  }
  if (item.status === 'confirmed') {
    return item.undone
      ? { icon: 'undone', label: 'Undone', tone: 'text-muted-foreground', counts: false }
      : { icon: 'confirmed', label: 'Confirmed', tone: 'text-owed', counts: true };
  }
  if (item.status === 'rejected') {
    return { icon: 'not-received', label: 'Not received', tone: 'text-owe', counts: false };
  }
  return { icon: 'not-received', label: 'Cancelled', tone: 'text-muted-foreground', counts: false };
}

/** Rows for a payments panel. `now` is read after the page's data so it stays out of the cached shell. */
export function PaymentRows({
  groupId,
  items,
  viewerName,
  now,
}: {
  groupId: string;
  items: PaymentListItem[];
  viewerName: string;
  now: Date;
}) {
  return items.map((p) => {
    const { icon, label, tone, counts } = look(p, viewerName);
    const from = p.fromName === viewerName ? 'You' : p.fromName;
    const to = p.toName === viewerName ? 'you' : p.toName;
    return (
      <Row
        key={p.id}
        href={`/groups/${groupId}/payments/${p.id}`}
        lead={<EventIcon kind={icon} />}
        title={`${from} paid ${to}`}
        subtitle={<span className={tone}>{label}</span>}
        trailing={
          <span className="flex flex-col items-end">
            <Amount
              centavos={p.amountCentavos}
              currency={p.currency}
              size="row"
              className={cn(!counts && 'text-muted-foreground line-through')}
            />
            <span className="text-[13px] text-muted-foreground">{formatRelative(new Date(p.createdAt), now)}</span>
          </span>
        }
      />
    );
  });
}
