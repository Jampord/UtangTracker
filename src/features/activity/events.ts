export type ExpenseSnapshot = {
  description: string;
  totalCentavos: number;
  currency: string;
  payerName: string;
  splits: Array<{ name: string; amountCentavos: number }>;
  occurredOn: string;
  dueOn: string | null;
};

export type ActivityEvent =
  | { type: "group_created"; payload: { name: string } }
  | { type: "group_renamed"; payload: { before: string; after: string } }
  | { type: "invite_regenerated"; payload: Record<string, never> }
  | {
      type:
        | "member_added"
        | "member_claimed"
        | "member_joined"
        | "member_unlinked"
        | "member_left"
        | "member_removed";
      payload: { name: string; newAdminName?: string };
    }
  | {
      type: "expense_created" | "expense_deleted";
      payload: { expense: ExpenseSnapshot };
    }
  | {
      type: "expense_updated";
      payload: { before: ExpenseSnapshot; after: ExpenseSnapshot };
    };

export type ActivityEntityType = "group" | "member" | "invite" | "expense";
