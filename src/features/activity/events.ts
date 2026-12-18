export type ExpenseSnapshot = {
  description: string;
  totalCentavos: number;
  currency: string;
  payerName: string;
  splits: Array<{ name: string; amountCentavos: number }>;
  occurredOn: string;
  dueOn: string | null;
};

export type PaymentSnapshot = {
  fromName: string;
  toName: string;
  amountCentavos: number;
  currency: string;
};

export type ActivityEvent =
  | { type: 'group_created'; payload: { name: string } }
  | { type: 'group_renamed'; payload: { before: string; after: string } }
  | { type: 'invite_regenerated'; payload: Record<string, never> }
  | {
      type: 'member_added' | 'member_claimed' | 'member_joined' | 'member_unlinked' | 'member_left' | 'member_removed';
      payload: { name: string; newAdminName?: string };
    }
  | { type: 'expense_created' | 'expense_deleted'; payload: { expense: ExpenseSnapshot } }
  | { type: 'expense_updated'; payload: { before: ExpenseSnapshot; after: ExpenseSnapshot } }
  | { type: 'payment_recorded'; payload: { payment: PaymentSnapshot; status: 'pending' | 'confirmed' } }
  | {
      type: 'payment_confirmed' | 'payment_rejected' | 'payment_cancelled' | 'payment_undone';
      payload: { payment: PaymentSnapshot };
    }
  | {
      type: 'share_disputed';
      payload: { description: string; name: string; amountCentavos: number; currency: string; reason: string };
    }
  | { type: 'dispute_withdrawn' | 'dispute_cleared'; payload: { description: string; name: string } }
  | { type: 'admin_assigned'; payload: { name: string } };

export type ActivityEntityType = 'group' | 'member' | 'invite' | 'expense' | 'payment';
