import { describe, expect, it } from 'vitest';
import type { ExpenseSnapshot } from './events';
import { describeEvent, duplicateMessage } from './describe';
import type { FeedItem } from './service';

const base = {
  id: 'e1',
  actorName: 'Ana',
  createdAt: new Date('2026-12-16T03:00:00Z'),
  entityType: 'group',
  entityId: null,
};
const snap: ExpenseSnapshot = {
  description: 'Samgyup',
  totalCentavos: 300000,
  currency: 'PHP',
  payerName: 'Ana',
  splits: [
    { name: 'Ana', amountCentavos: 150000 },
    { name: 'Ben', amountCentavos: 150000 },
  ],
  occurredOn: '2026-12-16',
  dueOn: null,
};

function text(item: Omit<FeedItem, 'id' | 'actorName' | 'createdAt' | 'entityType' | 'entityId'>) {
  return describeEvent({ ...base, ...item } as FeedItem);
}

describe('describeEvent', () => {
  it.each([
    [{ type: 'group_created', payload: { name: 'Barkada' } }, 'Ana created the group'],
    [
      { type: 'group_renamed', payload: { before: 'Barkada', after: 'Tropa' } },
      'Ana renamed the group to Tropa',
    ],
    [{ type: 'invite_regenerated', payload: {} }, 'Ana made a new invite link'],
    [{ type: 'member_added', payload: { name: 'Ben' } }, 'Ana added Ben'],
    [{ type: 'member_claimed', payload: { name: 'Ben' } }, 'Ana joined as Ben'],
    [{ type: 'member_joined', payload: { name: 'Ana' } }, 'Ana joined the group'],
    [{ type: 'member_unlinked', payload: { name: 'Ben' } }, 'Ana unlinked Ben'],
    [{ type: 'member_left', payload: { name: 'Ana' } }, 'Ana left the group'],
    [{ type: 'member_removed', payload: { name: 'Ben' } }, 'Ana removed Ben'],
    [{ type: 'expense_created', payload: { expense: snap } }, 'Ana added Samgyup (₱3,000.00)'],
    [{ type: 'expense_deleted', payload: { expense: snap } }, 'Ana deleted Samgyup (₱3,000.00)'],
    [
      {
        type: 'expense_updated',
        payload: {
          before: snap,
          after: { ...snap, description: 'Samgyup night' },
        },
      },
      'Ana edited Samgyup night',
    ],
  ] as const)('%o', (item, expected) => {
    expect(text(item as never).text).toBe(expected);
  });

  describe('payments, disputes and admin', () => {
    const pay = { fromName: 'Ben', toName: 'Ana', amountCentavos: 5000, currency: 'PHP' };
    const as = (actorName: string, item: Omit<FeedItem, 'id' | 'actorName' | 'createdAt' | 'entityType' | 'entityId'>) =>
      describeEvent({ ...base, actorName, ...item } as FeedItem);

    it.each([
      ['Ben', { type: 'payment_recorded', payload: { payment: pay, status: 'pending' } }, 'Ben recorded a ₱50.00 payment to Ana'],
      ['Ana', { type: 'payment_recorded', payload: { payment: pay, status: 'confirmed' } }, 'Ana recorded a ₱50.00 payment from Ben'],
      ['Ana', { type: 'payment_confirmed', payload: { payment: pay } }, "Ana confirmed Ben's ₱50.00 payment"],
      ['Ana', { type: 'payment_rejected', payload: { payment: pay } }, "Ana marked Ben's ₱50.00 payment as not received"],
      ['Ben', { type: 'payment_cancelled', payload: { payment: pay } }, 'Ben cancelled a ₱50.00 payment to Ana'],
      ['Ana', { type: 'payment_undone', payload: { payment: pay } }, "Ana undid Ben's ₱50.00 payment"],
      ['Ben', { type: 'dispute_withdrawn', payload: { description: 'Samgyup', name: 'Ben' } }, 'Ben withdrew the dispute on Samgyup'],
      ['Ana', { type: 'dispute_cleared', payload: { description: 'Samgyup', name: 'Ben' } }, "Ana's edit cleared Ben's dispute on Samgyup"],
      ['Ana', { type: 'admin_assigned', payload: { name: 'Ben' } }, 'Ben is now an admin'],
    ] as const)('%s %o', (actor, item, expected) => {
      expect(as(actor, item as never)).toEqual({ text: expected, details: [] });
    });

    it('quotes the dispute reason on a detail line', () => {
      expect(
        as('Ben', {
          type: 'share_disputed',
          payload: { description: 'Samgyup', name: 'Ben', amountCentavos: 10000, currency: 'PHP', reason: 'I skipped dessert' },
        }),
      ).toEqual({
        text: 'Ben disputed their share of Samgyup (₱100.00)',
        details: ['“I skipped dessert”'],
      });
    });
  });

  it('has no details for simple events', () => {
    expect(text({ type: 'member_added', payload: { name: 'Ben' } }).details).toEqual([]);
  });

  it('names the new admin when someone leaves', () => {
    expect(
      text({
        type: 'member_left',
        payload: { name: 'Ana', newAdminName: 'Ben' },
      }).details,
    ).toEqual(['Ben is now an admin']);
  });

  it('lists changed amount and payer', () => {
    const after = { ...snap, totalCentavos: 320000, payerName: 'Ben' };
    expect(text({ type: 'expense_updated', payload: { before: snap, after } }).details).toEqual([
      'Amount: ₱3,000.00 → ₱3,200.00',
      'Paid by: Ana → Ben',
    ]);
  });

  it('lists every changed field in order', () => {
    const after: ExpenseSnapshot = {
      ...snap,
      description: 'Samgyup night',
      splits: [{ name: 'Ben', amountCentavos: 300000 }],
      occurredOn: '2026-12-15',
      dueOn: '2026-12-31',
    };
    expect(text({ type: 'expense_updated', payload: { before: snap, after } }).details).toEqual([
      'Description: Samgyup → Samgyup night',
      'Split changed',
      'Date: Dec 16, 2026 → Dec 15, 2026',
      'Due date: none → Dec 31, 2026',
    ]);
  });
});

describe('duplicateMessage', () => {
  const match = {
    creatorName: 'Ana',
    isYou: false,
    totalCentavos: 320000,
    currency: 'PHP',
    description: 'Samgyup',
    createdAt: new Date('2026-12-16T03:00:00Z'),
  };
  const now = new Date('2026-12-16T03:02:30Z');

  it('names who logged it', () => {
    expect(duplicateMessage(match, now)).toBe('Ana logged ₱3,200.00 at Samgyup 2 minutes ago. Same thing?');
  });

  it('says You for your own', () => {
    expect(duplicateMessage({ ...match, isYou: true }, now)).toMatch(/^You logged /);
  });
});
