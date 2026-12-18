import {
  Banknote,
  CircleCheck,
  CircleX,
  Flag,
  FlagOff,
  Link2,
  LogOut,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type EventKind =
  | 'added'
  | 'edited'
  | 'deleted'
  | 'person-added'
  | 'joined'
  | 'group'
  | 'left'
  | 'payment'
  | 'confirmed'
  | 'not-received'
  | 'undone'
  | 'disputed'
  | 'withdrawn'
  | 'admin';

const ICONS: Record<EventKind, LucideIcon> = {
  added: Plus,
  edited: Pencil,
  deleted: Trash2,
  'person-added': UserPlus,
  joined: Link2,
  group: Users,
  left: LogOut,
  payment: Banknote,
  confirmed: CircleCheck,
  'not-received': CircleX,
  undone: Undo2,
  disputed: Flag,
  withdrawn: FlagOff,
  admin: Shield,
};

export function EventIcon({ kind }: { kind: EventKind }) {
  const Icon = ICONS[kind];
  return (
    <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-background text-muted-foreground">
      <Icon className="size-4" strokeWidth={1.75} />
    </span>
  );
}
