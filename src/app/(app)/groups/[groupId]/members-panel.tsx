import { Avatar } from '@/components/avatar';
import { Panel, Row } from '@/components/panel';
import type { GroupView } from '@/features/groups/service';
import { cn } from '@/lib/utils';

export function MemberBadge({ admin }: { admin?: boolean }) {
  return (
    <span
      className={cn(
        'rounded-full px-[9px] py-0.5 text-[13px] font-medium',
        admin ? 'bg-foreground text-background' : 'bg-background text-muted-foreground',
      )}
    >
      {admin ? 'Admin' : 'Not joined yet'}
    </span>
  );
}

export function MembersPanel({ group, children }: { group: GroupView; children?: React.ReactNode }) {
  return (
    <Panel title="Members">
      {group.members.map((m) => (
        <Row
          key={m.id}
          lead={<Avatar id={m.id} name={m.displayName} />}
          title={m.isYou ? `${m.displayName} (you)` : m.displayName}
          trailing={
            m.role === 'admin' ? <MemberBadge admin /> : m.isPlaceholder ? <MemberBadge /> : undefined
          }
        />
      ))}
      {children}
    </Panel>
  );
}
