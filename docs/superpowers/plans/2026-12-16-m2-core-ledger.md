# M2 Core Ledger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Group members log expenses (IOU, equal split, exact amounts), see who owes whom in each group and across groups on the home screen, edit and soft-delete their own expenses, get a duplicate warning, read the group's activity feed, and leave or remove members once their balance is zero. Every screen, M1 screens included, follows the production design in `docs/design.md`.

**Architecture:** Same layering as M1. Business rules live in service functions that take a `Db` and the acting user's id and are tested against PGlite. Pages read through services in async server components inside `<Suspense>`. Writes go through server actions wrapped in `runAction`. All money math is pure functions in `src/lib/money.ts`, `src/features/expenses/split.ts` and `src/features/balances/compute.ts`, written test-first. Balances are always computed from rows, never stored. Every write that changes the ledger or membership records an `activity_events` row in the same transaction.

**Decision: reads stay in server components in M2.** Freshness comes from a small client component that calls `router.refresh()` when the tab regains focus. TanStack Query (spec §13) arrives in M4, together with the persisted offline cache that needs it. React Hook Form arrives here for the expense form, the first form with dynamic rows.

**Tech Stack:** Everything from M1 (Next.js 16.5, React 19, TypeScript strict, Tailwind 4, shadcn/ui on base-ui, Zod 4, Better Auth 1.7, Drizzle 0.45 + node-postgres, Neon, Vitest 5 + PGlite, Playwright). New: `react-hook-form`, `@hookform/resolvers`.

**Spec:** `docs/spec.md` (sections 2, 3, 5 (dispute columns only), 6, 7, 11, 12, 14, 15, 16 milestone 2). Open follow-ups from M1: `docs/superpowers/m1-followups.md` ("Do early in M2"). Design: `docs/design.md` and `docs/design/mockup.html`.

## Global Constraints

Everything in the M1 plan's Global Constraints still holds. In addition:

- Amounts are stored as `bigint` centavos (Drizzle `bigint(..., { mode: 'number' })`), always with a `currency` `char(3)` column defaulting to `'PHP'`. The UI only offers PHP. Balances are computed per currency with no conversion.
- Amount input: accepts digits with optional thousands commas, an optional `₱` and spaces, and at most 2 decimals. More than ₱0 and at most ₱10,000,000 (`MAX_CENTAVOS = 1_000_000_000`).
- Equal split rounding: `base = floor(total / n)`; the leftover `r` centavos go one each to the first `r` participants in member join order (`joined_at` asc, then `id` asc). The resulting amounts are stored on the splits.
- A simple IOU ("Ben owes me ₱500") is stored as `split_type = 'exact'` with one split for the person who owes, whose amount equals the total.
- The payer may be a participant. A split whose member is the payer owes nothing.
- Expense, split and activity ids for expenses are UUIDs generated on the client (`crypto.randomUUID()`). Creating an expense with an id that already exists for the same group and creator returns the existing expense instead of failing (safe double submit).
- Description: whitespace trimmed and collapsed, 1–80 characters.
- Dates are `YYYY-MM-DD` strings (`date` columns, mode `'string'`). "Today" means today in `Asia/Manila`. A due date can't be before the expense date.
- Only the member who created an expense can edit or delete it. Deletes are soft (`deleted_at`). Deleted expenses are excluded from balances and lists and still appear in the activity feed.
- New expenses and edits may only reference active members (not left) of the same group. Placeholders can be payers and participants. Only signed-in members create entries.
- A member can leave, or be removed by an admin, only when every pairwise balance they have in that group is zero in every currency.
- Taglish allowed in M2 is only the settled-up empty state from spec §11: **"Walang utang! 🎉"** with **"You're all settled up"** shown under it.
- All UI follows `docs/design.md` and is built from the Task 3 components (`Amount`, `AmountField`, `Segmented`, `Panel`, `Row`, `ActionBar`, `BackLink`, `EmptyState`, `SettledState`), in both light and dark themes. Copy follows the Writing section of `docs/design.md`. Every amount on screen goes through `Amount`. Each screen's primary action sits in the `ActionBar`.
- Patterns from M1 that every UI task follows:
  - `cacheComponents: true` is on. Session- or DB-reading code sits in async components inside `<Suspense>` with a skeleton fallback. Never call `redirect()` or `notFound()` inside try/catch.
  - Client buttons are disabled until `useHydrated()` is true and while submitting.
  - Submit handlers use try/catch. Clear the submitting state on error paths only when success navigates away (otherwise in `finally`). A thrown action shows "Something went wrong. Try again."
  - After a successful write that changes page, navigate with `window.location.assign` (not `router.push`).
  - Confirms use `window.confirm`, like M1's settings actions.
  - Read `node_modules/next/dist/docs/` before using a Next.js API you have not used in this repo (AGENTS.md).
- E2E runs on port 3100 against `E2E_DATABASE_URL` via `npm run e2e`. Never reuse or stop a server on port 3000. Never print, edit or commit `.env.local`. Never stage `.claude/`.

## Review Focus

1. **Double tap on Save.** Exactly one expense is created, because the client id makes create idempotent. Pinned in Task 5 (service) and Task 8 (form keeps one id per form instance).
2. **Leftover centavos.** ₱100.00 split three ways stores 33.34, 33.33, 33.33 in join order and sums exactly to the total, including after an edit. Pinned in Tasks 2 and 5.
3. **Messy amounts.** "₱ 1,250.5" is ₱1,250.50. "1.234", "1,25", "-5" and "0" are rejected with a plain message, and exact amounts that don't add up to the total say by how much. Pinned in Tasks 2 and 8.
4. **Two people editing the same expense.** The second save is rejected with "Someone changed this expense while you were editing. Reload to see the latest." Pinned in Task 5.
5. **Leaving with money still owed, and people who left.** Leaving is blocked while any pairwise balance is non-zero. After someone leaves, their name still shows on old expenses, and they can't be picked for new ones. Pinned in Task 11 (service and E2E) and Task 5 (member validation).

---

## File Structure

```
src/proxy.ts                                     signed-out redirect with ?next= (Task 1)
src/components/page-skeleton.tsx                 Suspense fallback (Task 1)
src/app/(app)/refresh-on-focus.tsx               router.refresh() on focus (Task 1)
src/lib/money.ts                                 parse/format centavos (Task 2)
src/lib/dates.ts                                 todayInManila, formatDate, formatRelative (Task 2)
src/features/expenses/split.ts                   splitEqually, checkExactSplits (Task 2)
src/features/balances/compute.ts                 debtsFromSplits, netPairs, summarizeFor (Task 2)
src/db/schema/app.ts                             + expenses, expense_splits, activity_events (Task 4)
src/features/activity/events.ts                  event type union + payload types (Task 4)
src/features/activity/record.ts                  recordEvent(tx, ...) (Task 4)
src/features/expenses/input.ts                   expenseInputSchema (shared by form and service) (Task 5)
src/features/expenses/service.ts                 create/update/delete/get/list (Task 5)
src/features/expenses/actions.ts                 server actions (Task 8)
src/features/balances/service.ts                 getGroupBalances, getHomeSummary, isMemberSettled (Task 6)
src/features/activity/describe.ts                describeEvent, duplicateMessage (Task 7)
src/features/activity/service.ts                 listActivity (Task 7)
src/app/(app)/groups/[groupId]/expenses/new/page.tsx
src/app/(app)/groups/[groupId]/expenses/expense-form.tsx
src/app/(app)/groups/[groupId]/expenses/page.tsx                 all expenses
src/app/(app)/groups/[groupId]/expenses/[expenseId]/page.tsx     detail
src/app/(app)/groups/[groupId]/expenses/[expenseId]/edit/page.tsx
src/app/(app)/groups/[groupId]/expenses/[expenseId]/delete-expense-button.tsx
src/app/(app)/groups/[groupId]/balances-card.tsx
src/app/(app)/groups/[groupId]/expense-list.tsx
src/app/(app)/groups/[groupId]/activity/page.tsx
src/app/(app)/groups/[groupId]/leave-group-button.tsx
src/app/(app)/groups/[groupId]/settings/remove-member-button.tsx
tests/e2e/helpers/expenses.ts
src/components/{amount,action-bar,panel,logo,settled-state}.tsx   design system (Task 3)
tests/e2e/{a11y,expenses,balances,leave}.spec.ts
```

Unit and integration tests sit next to their source as `*.test.ts`.

---

### Task 1: App shell and M1 follow-ups

**Files:**
- Create: `src/proxy.ts`, `src/components/page-skeleton.tsx`, `src/app/(app)/refresh-on-focus.tsx`
- Modify: `src/app/(app)/layout.tsx`, every `(app)` page's `<Suspense>` (add `fallback={<PageSkeleton />}`), `src/app/(app)/groups/new/new-group-form.tsx`, `src/features/groups/service.ts` (`listGroupsForUser`), `src/db/schema/app.ts` (index), new migration in `drizzle/`
- Test: `src/features/groups/service.test.ts`, `src/features/invites/service.test.ts`, `src/features/members/service.test.ts`, `tests/e2e/groups.spec.ts`, new `tests/e2e/auth-redirect.spec.ts`

**Interfaces:**
- Produces: `PageSkeleton` component (no props); `RefreshOnFocus` component (no props), rendered once in the `(app)` shell.

- [ ] **Step 1: Write the failing tests**
  - `listGroupsForUser` › "counts members per group with other groups present": the user's group has 2 members, another group the user isn't in has 5 → the user sees one group with `memberCount` 2. (This pins behavior; the change itself is a query scope and an index.)
  - `claimPlaceholder` › "rejects a placeholder from another group": token for group A, `memberId` of a placeholder in group B → throws; the group B placeholder's `userId` is still null.
  - `regenerateInvite` and `unlinkMember` › "non-member gets NOT_FOUND": `rejects.toMatchObject({ code: 'NOT_FOUND' })`.
  - E2E `auth-redirect.spec.ts` › "signed-out deep link returns after sign-in": `page.request.get('/groups/new', { maxRedirects: 0 })` returns 307 with `location` `/sign-in?next=%2Fgroups%2Fnew`; then `page.goto('/groups/new')` → `signIn` → lands on `/groups/new`.
  - E2E `groups.spec.ts` › "non-admin gets 404 on settings": Ana creates a group (helper `createGroupWithPlaceholder`), Ben opens the invite link in a second browser context, joins as a new member, opens `/groups/<id>/settings` → sees "This page could not be found".
- [ ] **Step 2: Run them and confirm they fail** (`npm test`, `npm run e2e`). The service tests for cross-group claim and NOT_FOUND may already pass; that's fine, they pin behavior. The two E2E tests fail.
- [ ] **Step 3: Implement**
  - `src/proxy.ts`: Next 16 proxy (read the proxy guide in `node_modules/next/dist/docs/`). If `getSessionCookie(request)` from `better-auth/cookies` is null, return a 307 redirect to `/sign-in?next=<pathname+search, encodeURIComponent>`, or plain `/sign-in` when the path is `/`. Matcher excludes `/sign-in`, `/verify`, `/join/*`, `/api/*`, `/_next/*`, and files with an extension. Pages keep calling `requireUser()`; the proxy only checks that a cookie exists.
  - `PageSkeleton`: shadcn `Skeleton` (`npx shadcn@latest add skeleton`): a heading bar and three card-height blocks. Use it as the fallback of every `(app)` `<Suspense>`.
  - `RefreshOnFocus`: on `visibilitychange` to visible, and on `online`, call `router.refresh()` if at least 30 s passed since the last refresh. Render it in the `(app)` shell next to `SessionRefresh`.
  - `new-group-form.tsx`: clear `submitting` only on error paths, not after a successful `window.location.assign`.
  - `listGroupsForUser`: filter the count query with `inArray(groupMembers.groupId, ids)`. Add index `group_members_user_idx` on `group_members(user_id)`; run `npm run db:generate`.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run e2e`. All pass.
- [ ] **Step 5: Commit** `fix: real signed-out redirect, skeletons, refresh on focus, M1 follow-ups`

---

### Task 2: Money, dates, split and balance math (pure, test-first)

**Files:**
- Create: `src/lib/money.ts`, `src/lib/dates.ts`, `src/features/expenses/split.ts`, `src/features/balances/compute.ts`
- Test: next to each, `*.test.ts`

**Interfaces:**
- Produces:
  - `MAX_CENTAVOS = 1_000_000_000`
  - `parseAmount(input: string): number | null` — centavos, or `null` when the text is not a well-formed amount (sign and range are checked by the schemas below, so `"0"` returns `0`).
  - `amountSchema: z.ZodType<number, string>` — messages: malformed → `Enter an amount, like 1,250.50.`; `<= 0` → `Amount must be more than ₱0.`; `> MAX_CENTAVOS` → `Amount can't be more than ₱10,000,000.`
  - `formatMoney(centavos: number, currency = 'PHP'): string`
  - `todayInManila(now?: Date): string`, `isIsoDate(s: string): boolean`, `formatDate(iso: string): string`, `formatRelative(then: Date, now: Date): string`
  - `splitEqually(totalCentavos: number, memberIdsInJoinOrder: string[]): Array<{ memberId: string; amountCentavos: number }>`
  - `checkExactSplits(totalCentavos: number, amounts: Array<{ memberId: string; amountCentavos: number }>): string | null` — `null` when valid, else the message
  - `type Debt = { from: string; to: string; amountCentavos: number; currency: string }`
  - `debtsFromSplits(rows: Array<{ payerMemberId: string; memberId: string; amountCentavos: number; currency: string; disputed: boolean }>): Debt[]`
  - `type PairBalance = { debtor: string; creditor: string; amountCentavos: number; currency: string }`
  - `netPairs(debts: Debt[]): PairBalance[]` — one entry per pair and currency with a positive amount, sorted by amount desc, then debtor, then creditor
  - `summarizeFor(memberId: string, pairs: PairBalance[]): { owes: PairBalance[]; owed: PairBalance[] }`

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/money.test.ts
describe('parseAmount', () => {
  it.each([
    ['1250', 125000], ['1,250.50', 125050], ['₱ 1,250.5', 125050], [' 3200 ', 320000],
    ['0.01', 1], ['1,000,000', 100000000], ['0', 0],
  ])('%s → %i', (input, centavos) => expect(parseAmount(input)).toBe(centavos));
  it.each(['', 'abc', '1.234', '1,25', '12,34,567', '-5', '1.', '.5x'])('rejects %j', (input) =>
    expect(parseAmount(input)).toBeNull());
});
describe('amountSchema', () => {
  it('turns text into centavos', () => expect(amountSchema.parse('1,250.50')).toBe(125050));
  it('explains bad text', () =>
    expect(amountSchema.safeParse('1.234').error?.issues[0].message).toBe('Enter an amount, like 1,250.50.'));
  it('rejects zero', () =>
    expect(amountSchema.safeParse('0').error?.issues[0].message).toBe('Amount must be more than ₱0.'));
  it('rejects more than ten million', () =>
    expect(amountSchema.safeParse('10,000,000.01').error?.issues[0].message).toBe(
      "Amount can't be more than ₱10,000,000.",
    ));
});
describe('formatMoney', () => {
  it('always shows 2 decimals', () => expect(formatMoney(320000)).toBe('₱3,200.00'));
  it('shows centavos when there are any', () => expect(formatMoney(125050)).toBe('₱1,250.50'));
  it('formats one centavo', () => expect(formatMoney(1)).toBe('₱0.01'));
});

// src/lib/dates.test.ts
it('today in Manila crosses midnight before UTC does', () =>
  expect(todayInManila(new Date('2026-12-16T17:30:00Z'))).toBe('2026-12-17'));
it('formats a date', () => expect(formatDate('2026-12-16')).toBe('Dec 16, 2026'));
describe('formatRelative', () => {
  const now = new Date('2026-12-16T10:00:00Z');
  it.each([
    [30_000, 'just now'], [60_000, '1 minute ago'], [120_000, '2 minutes ago'],
    [3_600_000, '1 hour ago'], [7_200_000, '2 hours ago'],
  ])('%i ms ago → %s', (ms, text) => expect(formatRelative(new Date(now.getTime() - ms), now)).toBe(text));
  it('falls back to the date after a day', () =>
    expect(formatRelative(new Date('2026-12-14T10:00:00Z'), now)).toBe('Dec 14, 2026'));
});

// src/features/expenses/split.test.ts
it('gives leftover centavos to the first members in join order', () =>
  expect(splitEqually(10000, ['a', 'b', 'c'])).toEqual([
    { memberId: 'a', amountCentavos: 3334 },
    { memberId: 'b', amountCentavos: 3333 },
    { memberId: 'c', amountCentavos: 3333 },
  ]));
it('splits evenly when it divides', () =>
  expect(splitEqually(10000, ['a', 'b']).map((s) => s.amountCentavos)).toEqual([5000, 5000]));
it('always sums to the total', () => {
  for (const total of [1, 7, 99, 100001]) {
    for (const n of [1, 2, 3, 7, 12]) {
      const ids = Array.from({ length: n }, (_, i) => `m${i}`);
      expect(splitEqually(total, ids).reduce((s, x) => s + x.amountCentavos, 0)).toBe(total);
    }
  }
});
it('accepts exact amounts that add up', () =>
  expect(checkExactSplits(100000, [{ memberId: 'a', amountCentavos: 60000 }, { memberId: 'b', amountCentavos: 40000 }])).toBeNull());
it('says how far off exact amounts are', () =>
  expect(checkExactSplits(100000, [{ memberId: 'a', amountCentavos: 90000 }])).toBe(
    'The amounts add up to ₱900.00, but the total is ₱1,000.00.',
  ));
it('needs at least one amount', () =>
  expect(checkExactSplits(100000, [])).toBe("Enter at least one person's amount."));

// src/features/balances/compute.test.ts
it('ignores the payer’s own share and disputed shares', () =>
  expect(debtsFromSplits([
    { payerMemberId: 'a', memberId: 'a', amountCentavos: 100, currency: 'PHP', disputed: false },
    { payerMemberId: 'a', memberId: 'b', amountCentavos: 100, currency: 'PHP', disputed: true },
    { payerMemberId: 'a', memberId: 'c', amountCentavos: 100, currency: 'PHP', disputed: false },
  ])).toEqual([{ from: 'c', to: 'a', amountCentavos: 100, currency: 'PHP' }]));
it('nets opposite debts between two people', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 500, currency: 'PHP' },
    { from: 'b', to: 'a', amountCentavos: 200, currency: 'PHP' },
  ])).toEqual([{ debtor: 'a', creditor: 'b', amountCentavos: 300, currency: 'PHP' }]));
it('drops pairs that cancel out', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 500, currency: 'PHP' },
    { from: 'b', to: 'a', amountCentavos: 500, currency: 'PHP' },
  ])).toEqual([]));
it('keeps currencies apart', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 500, currency: 'PHP' },
    { from: 'b', to: 'a', amountCentavos: 500, currency: 'USD' },
  ])).toHaveLength(2));
it('does not net across different pairs', () =>
  expect(netPairs([
    { from: 'a', to: 'b', amountCentavos: 100, currency: 'PHP' },
    { from: 'c', to: 'a', amountCentavos: 100, currency: 'PHP' },
  ])).toHaveLength(2));
it('splits a member’s view into owes and owed', () => {
  const pairs = netPairs([
    { from: 'a', to: 'b', amountCentavos: 100, currency: 'PHP' },
    { from: 'c', to: 'a', amountCentavos: 300, currency: 'PHP' },
  ]);
  expect(summarizeFor('a', pairs)).toEqual({
    owes: [{ debtor: 'a', creditor: 'b', amountCentavos: 100, currency: 'PHP' }],
    owed: [{ debtor: 'c', creditor: 'a', amountCentavos: 300, currency: 'PHP' }],
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib src/features/expenses src/features/balances` — fails (modules missing).
- [ ] **Step 3: Implement.** `parseAmount`: strip `₱` and spaces, then match `^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$`, then compute centavos with integer math (never `parseFloat * 100`). `formatMoney`: `Intl.NumberFormat('en-PH', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 })` (always 2 decimals; the Messenger reminder text that drops `.00` is M4 work). Dates use `Intl.DateTimeFormat` with `timeZone: 'Asia/Manila'`.
- [ ] **Step 4: Run** the same command — passes.
- [ ] **Step 5: Commit** `feat: money, date, split and balance math`

---

### Task 3: Design system, dark mode and M1 screen polish

Brings every M1 screen up to the production design in `docs/design.md` (read it all first, including Writing and Quality floor). The target look for every screen and state, light and dark, is `docs/design/mockup.html`; open it in a browser and use the toggle at the top. Later UI tasks build on the components made here.

**Files:**
- Modify: `src/app/layout.tsx`, `src/app/globals.css`, every page and form under `src/app/sign-in/`, `src/app/verify/`, `src/app/onboarding/`, `src/app/join/`, `src/app/(app)/` (layout, home, `groups/new`, `groups/[groupId]`, `groups/[groupId]/settings`), `src/components/page-skeleton.tsx`, `src/components/ui/sonner.tsx`, `src/lib/money.ts` (+ test), `tests/e2e/helpers/auth.ts`, `tests/e2e/sign-in.spec.ts`, `.github/workflows/ci.yml`, `package.json`
- Create:
  - Components: `src/components/amount.tsx`, `amount-field.tsx`, `avatar.tsx` (`Avatar`, `GroupTile`), `date-tile.tsx`, `event-icon.tsx`, `segmented.tsx`, `action-bar.tsx`, `panel.tsx` (`Panel`, `Row`), `back-link.tsx`, `empty-state.tsx`, `settled-state.tsx`, `logo.tsx`, `who-me.tsx`, `theme-provider.tsx`
  - `src/app/(app)/account-menu.tsx` (replaces `sign-out-button.tsx`)
  - `src/app/not-found.tsx`, `src/app/error.tsx` (the Errors section of the mockup)
  - Brand: `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png`, `src/app/opengraph-image.tsx`, `src/app/join/[token]/opengraph-image.tsx`
  - Checks: `tests/e2e/a11y.spec.ts`, `tests/e2e/theme.spec.ts`, `lighthouserc.json`, `docs/qa-checklist.md`

**Interfaces:**
- Consumes: Task 2 `formatMoney`, `parseAmount`.
- Produces (every later UI task uses these instead of ad-hoc markup):
  ```tsx
  <Amount centavos={number} currency?="PHP" tone?: 'owe' | 'owed' | 'neutral' size?: 'hero' | 'row' | 'inline' />
  // always 2 decimals via formatMoney; currency sign at 0.7em / weight 500; tabular-nums; tone sets text-owe / text-owed
  <AmountField {...inputProps} />                      // ₱ inside the box, inputMode="decimal"; on blur, parseable text becomes formatAmountInput(centavos), anything else stays as typed
  <Segmented options={string[]} value onChange label /> // radio group styled as segments; selected uses mango
  <ActionBar>{primary button or link}</ActionBar>      // sticky bottom bar, safe-area padding; the page's one primary action
  <Panel title?: string action?: ReactNode>{children}</Panel>
  <Row lead? title subtitle? trailing? href? />         // 56px min height; line dividers inside a Panel; a muted chevron when href is set
  <BackLink href label />                              // chevron + parent name, 44px tall
  <EmptyState icon={LucideIcon} title? text action? />  // icon in a paper circle, optional bold line, one line, optional action
  <Avatar id name size?: 36 | 28 />                    // initial in one of six tints picked by hash(id) % 6; see design.md
  <GroupTile id name />                                // the group's initial in a tinted rounded square
  <DateTile iso />                                     // month over day, leads expense rows
  <EventIcon kind />                                   // activity row icon per event kind (design.md table)
  <Logo variant?: 'header' | 'hero' />               // header: mark 32px + wordmark 32px tall; hero: wordmark 66px tall, one line at 360px wide. Paths from docs/design/brand: letters fill currentColor, underline stroke var(--owe), role="img" aria-label="May Utang Ako?"
  <SettledState />                                     // "Walang utang! 🎉" (Kalam) over "You're all settled up"
  <WhoMe />                                            // the sign-in "who, me?" drawing; copy the SVG from the mockup's sign-in frame as is, with the filter id from useId()
  ```
  - `formatAmountInput(centavos: number): string` in `src/lib/money.ts` — `125000` → `1,250.00` (no currency sign; for input fields).

What changes (copy stays as in M1 except where the mockup or this list names new copy):
- **Tokens and dark mode:** replace the neutral shadcn variables in `globals.css` with the light and dark palettes in `docs/design.md` (`:root` and `.dark`), mapping them onto the shadcn names given in its Color table; add `owed` / `owe` / `mango` as Tailwind colors; radius tokens per the doc. Fix the self-referencing `--font-sans: var(--font-sans)`. Install `next-themes`; `ThemeProvider` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`, and `suppressHydrationWarning` on `<html>`. Check that it works with React 19.3 and `cacheComponents` (no flash of the wrong theme on a hard reload in either theme).
- **Fonts:** replace Geist with `Hanken_Grotesk` (variable) and `Kalam` (weight 700) from `next/font/google`, exposed as `--font-sans` and `--font-hand`.
- **Metadata:** `viewport` export with `themeColor: [{ media: '(prefers-color-scheme: light)', color: '#F6F7F9' }, { media: '(prefers-color-scheme: dark)', color: '#141A24' }]` and `viewportFit: 'cover'`. Root `metadata` title template `%s | May Utang Ako?`, default `May Utang Ako?`, description `Do I owe you? Track utang with your friends.`
- **App header:** `Logo` (header) on the left and an account button on the right (accessible name `Account`, shows the user's initial) opening a menu (`npx shadcn@latest add dropdown-menu`) with the user's name and email, a `Theme` choice of `System` / `Light` / `Dark` (radio items), and `Sign out`. Remove the "Signed in as {name}" line.
- **Sign-in, verify, onboarding, join:** as in the mockup: the email step shows `WhoMe` above a centered hero `Logo` with "Do I owe you?" under it (the code step leaves the drawing out to make room for the keyboard); 48 px inputs; the code field keeps `autoComplete="one-time-code"` and `inputMode="numeric"` with large tabular digits; primary buttons in the `ActionBar`. New copy: the email field's help line `We'll email you a code. No password needed.`; the code step gets the title `Check your email` and a back link `Email` (same as `Use a different email`). The invalid invite page uses `EmptyState` with the `LinkOff` icon, the title `This link doesn't work anymore`, the M1 sentence, and a `Go to your groups` action. Join rows use `Avatar` and a chevron; the join heading has the `GroupTile`.
- **Home:** group list as `Row`s in one `Panel`, each led by its `GroupTile` and ending in a chevron; empty state `No groups yet. Create one and invite your friends.` with the `Users` icon; `New group` moves into the `ActionBar` (still a link named `New group`).
- **New group:** `BackLink` to `Groups`, help line `You can add people and get the invite link next.`, `Create group` in the `ActionBar`.
- **Group page:** `BackLink` `Groups`; the `Settings` link becomes an icon button that keeps the accessible name `Settings`; members (each led by an `Avatar`) and invite link in `Panel`s, the link shown in a `paper` field with a `link` icon, invite help line `Anyone with this link can join and see the group's expenses.`
- **Not found and errors:** `not-found.tsx` (`Page not found`, `The link may be old or mistyped, or you're not in this group.`, `Go to your groups`) and `error.tsx` (`Something went wrong`, `This page didn't load. Try again, or go back to your groups.`, `Try again` calling `reset`, `Go to your groups`).
- **Skeletons:** `PageSkeleton` matches the mockup's loading frame (title bar, one panel, three rows).
- **Toasts:** Sonner bottom-center, offset above the `ActionBar`, colors per the Components table.
- **Brand assets:** the sources are final in `docs/design/brand/` (see `docs/design.md`, Brand assets): copy `favicon.svg` to `src/app/icon.svg`, export `favicon.ico` (32/16) from it, and export `apple-icon.png` (180) from `icon.svg` (commit the files; add the export script only if it is a one-liner). `opengraph-image.tsx` (1200×630) as in the mockup's default card. `join/[token]/opengraph-image.tsx` plus `generateMetadata` on the join page: valid token → title `Join {group} on May Utang Ako?`, description `{n} members already track who owes what here.` and the invite card with the group name and member count; invalid token → the default card and title. Draw the app icon and wordmark in the cards from the brand SVGs (`icon.svg`, `wordmark.svg`) (as data-URI images), and load Hanken Grotesk for the card text from the `@fontsource/hanken-grotesk` package `.woff` files (add it as a dependency) rather than fetching Google Fonts at runtime. No member names in the card or metadata.
- **Quality floor:** visible focus ring (2 px `ring` with the mango halo), 44 px minimum tap targets, `prefers-reduced-motion` removes the dialog, menu and expand transitions, no text below 13 px, AA contrast in both themes.

- [ ] **Step 1: Write the failing tests**
  - `src/lib/money.test.ts`: `formatAmountInput(125000)` → `1,250.00`; `formatAmountInput(1)` → `0.01`.
  - `tests/e2e/a11y.spec.ts` with `@axe-core/playwright` (`npm install -D @axe-core/playwright`): for the sign-in page, the home page with one group, the group page and the settings page, in both `colorScheme: 'light'` and `'dark'` (`page.emulateMedia`), `new AxeBuilder({ page }).analyze()` has no violations with impact `serious` or `critical`.
  - `tests/e2e/theme.spec.ts`: with `colorScheme: 'dark'` the `<html>` element has class `dark`; choosing `Light` in the `Account` menu removes it, and it stays removed after a reload.
  - `sign-in.spec.ts`: replace the `Signed in as Ana` checks with opening the `Account` menu and expecting `Ana` and the email in it, and `Sign out` as a menu item.
  - `tests/e2e/helpers/auth.ts`: detect "signed in" by the `Account` button instead of the `Sign out` button.
  - A join-page test: `GET /join/<valid token>` HTML contains `<meta property="og:title" content="Join Barkada on May Utang Ako?">`; an invalid token's page has the default `og:title` `May Utang Ako?`.
- [ ] **Step 2: Run** `npm test` and `npm run e2e` — the changed and new tests fail.
- [ ] **Step 3: Implement.** Build the components first, then restyle screen by screen against the mockup. Base-ui shadcn components have no `asChild`; use their `render` prop where a link must look like a button.
- [ ] **Step 4: Lighthouse CI.** `npm install -D @lhci/cli`; `lighthouserc.json` runs against the production build (`npm run start` on port 3100, the e2e database) for `/sign-in` and `/join/<a seeded invalid token>` with the default mobile profile, 3 runs, and assertions `categories:performance >= 0.9`, `categories:accessibility = 1`, `categories:best-practices >= 0.95`. Add a `lighthouse` step after the build in `.github/workflows/ci.yml` and an npm script `lhci`. Run it locally once — passes.
- [ ] **Step 5: Check it visually.** With `npm run dev`, take Playwright screenshots at 390×844 of sign-in, home, group, settings, not-found and a join page, in light and dark (save them under `test-results/`, not in the repo), and compare against the mockup. Fix anything that differs in hierarchy, spacing or color. Check the icon at 16 px in a browser tab. Then run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run e2e` — all pass.
- [ ] **Step 6: Write `docs/qa-checklist.md`**: once per milestone, on a real iPhone (Safari and the Messenger in-app browser) and a real Android phone (Chrome): VoiceOver and TalkBack through sign-in, join and add expense (every control announces its name and state; amounts read with their direction); one-time-code autofill on iPhone; the action bar clears the home indicator; dark mode follows the phone; the invite link previews correctly when pasted in Messenger; text at the phone's largest font size doesn't clip. Each item a checkbox with room for the date and phone.
- [ ] **Step 7: Commit** `feat: production design system, dark mode and restyled M1 screens`

---

### Task 4: Ledger schema and activity recorder

**Files:**
- Modify: `src/db/schema/app.ts`; new migration via `npm run db:generate`
- Create: `src/features/activity/events.ts`, `src/features/activity/record.ts`
- Test: `src/db/schema/app.test.ts`, `src/features/activity/record.test.ts`

**Interfaces:**
- Produces:
  - Tables (spec §14 names, plural like M1):
    - `splitType` pg enum `('equal', 'exact')`.
    - `expenses`: `id uuid pk` (no default; client supplies it), `group_id`, `payer_member_id` → group_members, `description text`, `total_centavos bigint`, `currency char(3) default 'PHP'`, `split_type`, `occurred_on date`, `due_on date null`, `created_by_member_id`, `created_at`, `updated_at` (`notNull().defaultNow()`), `deleted_at null`. Index `expenses_group_idx` on `(group_id, occurred_on)`. Check constraint `total_centavos > 0`.
    - `expense_splits`: `id uuid pk defaultRandom`, `expense_id` → expenses, `member_id` → group_members, `amount_centavos bigint` (check `>= 0`), `disputed_at null`, `dispute_reason text null`. Unique `expense_splits_member_uq (expense_id, member_id)`.
    - `activity_events`: `id uuid pk defaultRandom`, `group_id`, `actor_member_id` → group_members, `type text`, `entity_type text`, `entity_id uuid null`, `payload jsonb not null default '{}'`, `created_at`. Index `activity_events_group_idx (group_id, created_at)`.
  - `events.ts`:
    ```ts
    export type ExpenseSnapshot = {
      description: string; totalCentavos: number; currency: string; payerName: string;
      splits: Array<{ name: string; amountCentavos: number }>; occurredOn: string; dueOn: string | null;
    };
    export type ActivityEvent =
      | { type: 'group_created'; payload: { name: string } }
      | { type: 'group_renamed'; payload: { before: string; after: string } }
      | { type: 'invite_regenerated'; payload: Record<string, never> }
      | { type: 'member_added' | 'member_claimed' | 'member_joined' | 'member_unlinked' | 'member_left' | 'member_removed'; payload: { name: string; newAdminName?: string } }
      | { type: 'expense_created' | 'expense_deleted'; payload: { expense: ExpenseSnapshot } }
      | { type: 'expense_updated'; payload: { before: ExpenseSnapshot; after: ExpenseSnapshot } };
    ```
  - `recordEvent(tx: Db, input: { groupId: string; actorMemberId: string; entityType: 'group' | 'member' | 'invite' | 'expense'; entityId: string | null } & ActivityEvent): Promise<void>`

- [ ] **Step 1: Write the failing tests**
  - `app.test.ts` › "expense splits are unique per member": second insert with the same `(expense_id, member_id)` → `isUniqueViolationOn(err, 'expense_splits_member_uq')`.
  - `app.test.ts` › "expense total must be positive": insert `total_centavos: 0` → rejects.
  - `record.test.ts` › "stores the event with its payload": `recordEvent(db, { type: 'group_renamed', payload: { before: 'A', after: 'B' }, ... })` → the row's `payload` equals `{ before: 'A', after: 'B' }` and `type` is `'group_renamed'`.
- [ ] **Step 2: Run** `npx vitest run src/db src/features/activity` — fails.
- [ ] **Step 3: Implement** the tables, `npm run db:generate`, check the SQL by reading it (one new migration, additive only), then `recordEvent`.
- [ ] **Step 4: Run** the tests — pass. Apply to the dev and e2e databases: `npm run db:migrate`, then the e2e command from the README.
- [ ] **Step 5: Commit** `feat: expenses, splits and activity events tables`

---

### Task 5: Expense service

**Files:**
- Create: `src/features/expenses/input.ts`, `src/features/expenses/service.ts`
- Test: `src/features/expenses/input.test.ts`, `src/features/expenses/service.test.ts`

**Interfaces:**
- Consumes: Task 2 math, Task 4 tables and `recordEvent`, `requireMembership`, `parseOrInvalid`.
- Produces:
  ```ts
  // input.ts — the same schema validates the form (client) and the service (server)
  export const expenseInputSchema: z.ZodType<ExpenseInput, unknown>;
  export type ExpenseInput = {
    description: string;                 // normalized, 1–80
    amount: string;                      // as typed; parsed with amountSchema
    payerMemberId: string;
    mode: 'equal' | 'exact' | 'iou';
    participantIds: string[];            // mode 'equal'
    exactAmounts: Record<string, string>; // mode 'exact': memberId → amount text ('' = not included)
    debtorMemberId: string | null;        // mode 'iou'
    occurredOn: string;                   // YYYY-MM-DD
    dueOn: string | null;                 // YYYY-MM-DD or null
  };

  // service.ts
  export type DuplicateMatch = { creatorName: string; isYou: boolean; totalCentavos: number; currency: string; description: string; createdAt: Date };
  export function createExpense(db: Db, input: { actorUserId: string; groupId: string; expenseId: string; data: unknown; confirmDuplicate: boolean }):
    Promise<{ status: 'created'; expenseId: string } | { status: 'possible_duplicate'; match: DuplicateMatch }>;
  export function updateExpense(db: Db, input: { actorUserId: string; groupId: string; expenseId: string; data: unknown; expectedUpdatedAt: string }): Promise<void>;
  export function deleteExpense(db: Db, input: { actorUserId: string; groupId: string; expenseId: string }): Promise<void>;
  export type ExpenseDetail = {
    id: string; description: string; totalCentavos: number; currency: string; mode: 'equal' | 'exact' | 'iou';
    payer: { id: string; name: string }; splits: Array<{ memberId: string; name: string; amountCentavos: number; disputed: boolean }>;
    occurredOn: string; dueOn: string | null; createdBy: { memberId: string; name: string }; canEdit: boolean; updatedAt: string;
  };
  export function getExpenseDetail(db: Db, input: { actorUserId: string; groupId: string; expenseId: string }): Promise<ExpenseDetail>;
  export type ExpenseListItem = {
    id: string; description: string; totalCentavos: number; currency: string; payerName: string; occurredOn: string; dueOn: string | null;
    viewerShare: { kind: 'owe' | 'lent' | 'none'; amountCentavos: number };
  };
  export function listExpenses(db: Db, input: { actorUserId: string; groupId: string; limit?: number }): Promise<ExpenseListItem[]>;
  ```

Rules (copy is exact). `expenseInputSchema` owns the description, equal, IOU, exact, due-date and valid-date rules below, plus `amountSchema` on `amount` and `parseAmount` on each non-empty exact amount, so the form shows them before submitting; its output keeps `amount` as text. The service re-parses with the same schema and owns the rest:
- Description messages: empty → `Describe the expense.`; too long → `Use 80 characters or fewer.`
- `mode: 'equal'` with no participants → `Pick at least one person to split with.`
- `mode: 'iou'` with no debtor, or debtor = payer → `Pick someone other than the person who paid.`
- `mode: 'exact'` → `checkExactSplits` message.
- Payer, participants and debtor must be active members of this group → `That person isn't in this group anymore.`
- `dueOn` before `occurredOn` → `The due date can't be before the expense date.`
- Bad date strings → `Pick a valid date.`
- Edit or delete by anyone but the creator → `DomainError('FORBIDDEN', 'Only the person who added this expense can change it.')`
- Missing, deleted, or other group's expense → `DomainError('NOT_FOUND', 'Expense not found.')`
- `expectedUpdatedAt` differs from the row → `DomainError('CONFLICT', 'Someone changed this expense while you were editing. Reload to see the latest.')`
- `expenseId` that is not a UUID → `NOT_FOUND`.
- Duplicate check (create only, skipped when `confirmDuplicate` is true): a non-deleted expense in the same group, same `total_centavos` and currency, `created_at` within the last 30 minutes → return `possible_duplicate` with the most recent match and write nothing.
- Idempotency: if `expenseId` already exists, created by the same member in the same group, return `{ status: 'created', expenseId }` without the duplicate check and without writing. Otherwise an existing id → `DomainError('CONFLICT', 'Something went wrong. Try again.')`.
- Create, update and delete each run in one transaction that writes the expense, replaces the splits (update), and records `expense_created` / `expense_updated` (before and after snapshots) / `expense_deleted`. Update sets `updated_at = now()`.
- `viewerShare`: viewer is payer → `lent` = total − viewer's own split; viewer has a split → `owe` = that split; otherwise `none` with 0.
- `mode` on read: `equal` when `split_type = 'equal'`; `iou` when exact with one split whose member is not the payer; else `exact`.
- `listExpenses` excludes deleted, orders by `occurred_on desc, created_at desc`, default `limit` 20.

- [ ] **Step 1: Write the failing tests** (in `service.test.ts`, using `createTestDb`, `createTestUser`, `createGroup`, `addPlaceholder`). Names and key assertions:
  - "creates an equal split in join order": Ana (creator, joined first), Ben, Cy; ₱100 equal among all three → splits 3334 (Ana), 3333, 3333; one `expense_created` event.
  - "creates an IOU": payer Ana, debtor Ben, ₱500 → `split_type` `'exact'`, one split Ben 50000, detail `mode` `'iou'`.
  - "creates exact splits that add up" and "rejects exact splits that don't add up" (message from Task 2).
  - "rejects a payer from another group" and "rejects a member who left" → `That person isn't in this group anymore.`
  - "a non-member cannot create" → `NOT_FOUND`.
  - "same id twice creates one expense": call `createExpense` twice with the same `expenseId` → both return `created`, one row, one event.
  - "warns about a likely duplicate" → second create with a different id and the same total within 30 min returns `possible_duplicate` with `isYou: true`; nothing written. With `confirmDuplicate: true` it is created.
  - "no warning after 30 minutes": set the first row's `created_at` to 31 minutes ago → `created`.
  - "only the creator can edit or delete" → `FORBIDDEN`.
  - "edit recomputes splits and records before and after": change ₱100 → ₱200 → splits 6667/6667/6666; event payload `before.totalCentavos` 10000, `after.totalCentavos` 20000.
  - "edit with a stale updatedAt is rejected" → `CONFLICT` with the exact message.
  - "delete hides the expense from the list" → `listExpenses` empty; `getExpenseDetail` → `NOT_FOUND`; an `expense_deleted` event exists.
  - "viewerShare from the viewer's side": Ana paid ₱300 equal among 3 → Ana `lent` 20000; Ben `owe` 10000; a fourth member not included → `none`.
  - In `input.test.ts`: "normalizes the description" (`'  Samgyup   night '` → `'Samgyup night'`) and each message above that the schema owns.
- [ ] **Step 2: Run** `npx vitest run src/features/expenses` — fails.
- [ ] **Step 3: Implement.** Load the group's active members once (ordered `joined_at, id`) for validation and equal-split order. Snapshots use member display names at the time of the write.
- [ ] **Step 4: Run** — passes. Run the whole `npm test`.
- [ ] **Step 5: Commit** `feat: expense service with idempotent create, duplicate check and optimistic edits`

---

### Task 6: Balance service

**Files:**
- Create: `src/features/balances/service.ts`
- Test: `src/features/balances/service.test.ts`

**Interfaces:**
- Consumes: Task 2 `debtsFromSplits`, `netPairs`, `summarizeFor`; Task 5 to create fixtures.
- Produces:
  ```ts
  export type Money = { amountCentavos: number; currency: string };
  export type GroupBalances = {
    viewer: { owes: Array<Money & { memberId: string; name: string }>; owed: Array<Money & { memberId: string; name: string }> };
    everyone: Array<Money & { debtor: { id: string; name: string }; creditor: { id: string; name: string } }>;
  };
  export function getGroupBalances(db: Db, input: { actorUserId: string; groupId: string }): Promise<GroupBalances>;
  export function isMemberSettled(db: Db, groupId: string, memberId: string): Promise<boolean>;
  export type HomeSummary = {
    groups: Array<{ id: string; name: string; memberCount: number; youOwe: Money[]; owedToYou: Money[] }>;
    friends: Array<{ userId: string; name: string; youOwe: Money[]; owesYou: Money[] }>;
  };
  export function getHomeSummary(db: Db, userId: string): Promise<HomeSummary>;
  ```
- Rules: only non-deleted expenses count; disputed splits are excluded. Names include members who left. `groups` keeps M1's order and member counts (replaces `listGroupsForUser` on the home page). `youOwe` and `owedToYou` are sums over the viewer's pairs in that group, per currency, not netted against each other. `friends` groups pairs across the viewer's groups by the other side's `user_id` (claimed members only; placeholders are skipped) and sums `youOwe` and `owesYou` separately, per currency, with no cross-group netting. `name` is the account name (`user.name`). Friends with nothing in either list are omitted. Sorted by name.

- [ ] **Step 1: Write the failing tests**
  - "group balances from the viewer's side": Ana pays ₱300 equal among Ana, Ben, Cy → Ana `owed` Ben 10000 and Cy 10000; `everyone` has two lines.
  - "IOUs in both directions net per pair": Ana pays ₱100 for Ben (IOU), Ben pays ₱40 for Ana (IOU) → one line, Ben owes Ana 6000.
  - "deleted expenses don't count" → after `deleteExpense`, everything empty.
  - "disputed shares don't count": set `disputed_at` on Ben's split directly → Ben's line gone, Cy's stays.
  - "isMemberSettled": true for a fresh member, false while they owe, true after the expense is deleted.
  - "home summary keeps groups apart": Ana and Ben (claimed) in two groups; group 1 Ben owes Ana ₱100, group 2 Ana owes Ben ₱100 → group cards show ₱100 each way; `friends` has Ben with `youOwe` 10000 and `owesYou` 10000 (not netted to zero).
  - "home summary skips placeholders in friends".
- [ ] **Step 2: Run** `npx vitest run src/features/balances` — fails.
- [ ] **Step 3: Implement.** Load aggregated rows with one query per call: `sum(amount_centavos)` from splits joined to non-deleted expenses, `group by expense.group_id, payer_member_id, split.member_id, currency, disputed` for the relevant groups, then feed the pure functions.
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `feat: group and home balances`

---

### Task 7: Activity feed service and M1 events

**Files:**
- Create: `src/features/activity/describe.ts`, `src/features/activity/service.ts`
- Modify: `src/features/groups/service.ts` (`createGroup`, `renameGroup`), `src/features/members/service.ts` (`addPlaceholder`, `unlinkMember`), `src/features/invites/service.ts` (`claimPlaceholder`, `joinAsNewMember`, `regenerateInvite`)
- Test: `describe.test.ts`, `service.test.ts` in `src/features/activity/`; extend the existing service tests

**Interfaces:**
- Produces:
  ```ts
  export type FeedItem = { id: string; actorName: string; createdAt: Date } & ActivityEvent;
  export function listActivity(db: Db, input: { actorUserId: string; groupId: string; limit?: number }): Promise<FeedItem[]>; // newest first, default 100
  export function describeEvent(item: FeedItem): { text: string; details: string[] };
  export function duplicateMessage(match: DuplicateMatch, now: Date): string;
  ```
- `describeEvent` texts (exact):

| type | text |
|---|---|
| `group_created` | `{actor} created the group` |
| `group_renamed` | `{actor} renamed the group to {after}` |
| `invite_regenerated` | `{actor} made a new invite link` |
| `member_added` | `{actor} added {name}` |
| `member_claimed` | `{actor} joined as {name}` |
| `member_joined` | `{actor} joined the group` |
| `member_unlinked` | `{actor} unlinked {name}` |
| `member_left` | `{actor} left the group` (+ detail `{newAdminName} is now an admin` when set) |
| `member_removed` | `{actor} removed {name}` |
| `expense_created` | `{actor} added {description} ({amount})` |
| `expense_deleted` | `{actor} deleted {description} ({amount})` |
| `expense_updated` | `{actor} edited {after.description}` |

  `expense_updated` details, one line per changed field, in this order: `Description: {before} → {after}`, `Amount: {before} → {after}`, `Paid by: {before} → {after}`, `Split changed`, `Date: {before} → {after}` (formatted dates), `Due date: {before or "none"} → {after or "none"}`.
- `duplicateMessage`: `{creatorName or "You"} logged {amount} at {description} {formatRelative}. Same thing?` — e.g. `Ana logged ₱3,200.00 at Samgyup 2 minutes ago. Same thing?`

- [ ] **Step 1: Write the failing tests**
  - `describe.test.ts`: one case per row of the table; `expense_updated` with amount and payer changed → details `['Amount: ₱3,000.00 → ₱3,200.00', 'Paid by: Ana → Ben']`; `duplicateMessage` with `isYou` → starts with `You logged`.
  - `service.test.ts`: "feed is newest first and readable by members only" (non-member → `NOT_FOUND`); "creating a group, adding a placeholder, joining and renaming each record one event" (assert the sequence of `type`s).
- [ ] **Step 2: Run** `npx vitest run src/features` — the new tests fail.
- [ ] **Step 3: Implement.** Wrap each modified M1 write in `db.transaction` and call `recordEvent` inside it. `actorName` is the actor member's display name (members who left included).
- [ ] **Step 4: Run** `npm test` — all pass, M1 tests included.
- [ ] **Step 5: Commit** `feat: activity feed and events for group and member changes`

---

### Task 8: Expense form (create and edit) with duplicate warning

**Files:**
- Create: `src/features/expenses/actions.ts`, `src/app/(app)/groups/[groupId]/expenses/expense-form.tsx`, `src/app/(app)/groups/[groupId]/expenses/new/page.tsx`, `src/app/(app)/groups/[groupId]/expenses/[expenseId]/edit/page.tsx`, `tests/e2e/helpers/expenses.ts`, `tests/e2e/expenses.spec.ts`
- Modify: `package.json` (add `react-hook-form`, `@hookform/resolvers`)

**Interfaces:**
- Consumes: Task 5 service and `expenseInputSchema`; Task 7 `duplicateMessage`.
- Produces:
  - `createExpenseAction(groupId: string, expenseId: string, data: ExpenseInput, confirmDuplicate: boolean): Promise<ActionResult<{ status: 'created'; expenseId: string } | { status: 'possible_duplicate'; message: string }>>` — the action formats the message with `duplicateMessage(match, new Date())`.
  - `updateExpenseAction(groupId: string, expenseId: string, data: ExpenseInput, expectedUpdatedAt: string): Promise<ActionResult<null>>`
  - Both call `requireUser()` first and `revalidatePath` for `/`, `/groups/<id>`, `/groups/<id>/expenses`, and the expense's detail page.
  - E2E helper `addExpense(page, groupId, opts: { description: string; amount: string; mode: 'equal' | 'exact' | 'iou'; payer?: string; participants?: string[]; exact?: Record<string, string>; debtor?: string }): Promise<void>`

UI (copy exact):
- Page titles: `Add expense` / `Edit expense`.
- Fields: `What was it for?` (text), `Amount` (Task 3 `AmountField`: `₱` inside, `inputMode="decimal"`, reformats on blur), `Paid by` (select of active members, default the viewer), split mode as a Task 3 `Segmented` with `Split equally` / `Exact` / `One owes`, `Date` (date input, default `todayInManila()`), `Due date (optional)`.
- `Split equally`: a checkbox per active member, all checked by default, in join order; under it `{formatMoney(base)} each` (or `About {amount} each` when there is a leftover).
- `Exact`: an `AmountField` per active member, each row led by the member's `Avatar`; a live line `Left to assign: {amount}` or `{amount} over the total`, or nothing when it matches.
- `One owes`: select `Who owes?` (members other than the payer), with the help line `{name} will owe you {amount}.` when the viewer paid.
- `Save` sits in the `ActionBar`; the back link (`‹ {group name}`) is the way out, with no separate Cancel button. Toasts: `Expense added`, `Expense updated`.
- React Hook Form with `zodResolver(expenseInputSchema)`; field errors show under each field; server errors show above the Save button.
- The form creates its `expenseId` once with `useState(() => crypto.randomUUID())`, so retries and double taps reuse it.
- Duplicate warning: when the action returns `possible_duplicate`, show an alert dialog (`npx shadcn@latest add alert-dialog`) with the message and buttons `Save anyway` (resubmits with `confirmDuplicate: true`) and `Cancel`.
- Edit page: loads `getExpenseDetail`; `notFound()` when it doesn't exist; when `canEdit` is false, `notFound()` too. Pre-fills from the detail (`mode`, amounts formatted without `₱`), submits `expectedUpdatedAt`.
- On success: `window.location.assign('/groups/<id>')` after create, the detail page after edit.

- [ ] **Step 1: Write the failing E2E tests** in `expenses.spec.ts` (Ana signs in, `createGroupWithPlaceholder(page, 'Barkada', 'Ben')`, add placeholder `Cy` too):
  - "logs an equal split": `₱300.00` Samgyup equal among all three → back on the group page the expense shows `Ana paid ₱300.00` and `You lent ₱200.00`.
  - "logs an IOU": `One owes`, Ben, `500` → `You lent ₱500.00`.
  - "exact amounts must add up": ₱1,000 with Ben 600 and Cy 300 → `Left to assign: ₱100.00`; Save shows `The amounts add up to ₱900.00, but the total is ₱1,000.00.`; fixing Cy to 400 saves.
  - "warns about a duplicate": log ₱300 twice → dialog text matches `/Same thing\?/`; `Cancel` leaves one expense; again → `Save anyway` → two expenses.
  - "rejects a bad amount": `1.234` → `Enter an amount, like 1,250.50.`
  - "edits an expense": open the expense, `Edit expense`, change amount to `450` → detail shows `₱450.00`; typing `1250` in Amount and leaving the field shows `1,250.00`.
- [ ] **Step 2: Run** `npm run e2e` — new tests fail.
- [ ] **Step 3: Implement.** Add the dependencies with `npm install react-hook-form @hookform/resolvers` (check that the resolver supports Zod 4; use `@hookform/resolvers/zod`). Add shadcn `select`, `checkbox`, `radio-group` and `alert-dialog` as needed (base-ui variants; no `asChild`). The new page and edit page follow the Suspense + skeleton pattern. Until Task 9 adds the detail page, the edit test can navigate directly to `/groups/<id>/expenses/<expenseId>/edit` by reading the id from the list link; update it in Task 9 if needed.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run e2e` — all pass.
- [ ] **Step 5: Commit** `feat: add and edit expenses`

---

### Task 9: Group page, expense pages and activity page

**Files:**
- Create: `balances-card.tsx`, `expense-list.tsx` (in `src/app/(app)/groups/[groupId]/`), `expenses/page.tsx`, `expenses/[expenseId]/page.tsx`, `expenses/[expenseId]/delete-expense-button.tsx`, `activity/page.tsx`, `tests/e2e/balances.spec.ts`
- Modify: `src/app/(app)/groups/[groupId]/page.tsx`, `src/features/expenses/actions.ts` (`deleteExpenseAction`)

**Interfaces:**
- Consumes: Tasks 5, 6, 7 services.
- Produces: `deleteExpenseAction(groupId: string, expenseId: string): Promise<ActionResult<null>>` (same revalidation as Task 8).

Group page layout, top to bottom (copy exact):
1. Back link, group name heading and member count, and the `Settings` icon button for admins (Task 3). `Add expense` (link to `/groups/<id>/expenses/new`) is the page's `ActionBar` action.
2. **Balances** card:
   - Viewer lines: `You owe {name} {amount}` and `{name} owes you {amount}`. The largest one is the hero (its sentence without the amount, e.g. `Ben owes you`, over a hero-size `Amount`); the others are `Row`s with the amount trailing. Tones: `owed` for what others owe the viewer, `owe` for what the viewer owes.
   - When the viewer has no lines: `<SettledState />`.
   - Below, a `Row` `Everyone's balances` with the number of pairs, which expands in place (a disclosure button, `aria-expanded`) to one line per pair: `{debtor} owes {creditor} {amount}`. Hidden when there are no pairs. E2E tests expand it before checking pairs.
3. **Expenses** card: `listExpenses` (20 newest). Each row links to the detail page and leads with a `DateTile` and shows the description, `{payer} paid {amount}`, and the viewer's share: `You owe {amount}`, `You lent {amount}`, or `Not involved`. Empty: `No expenses yet. Add the first one.` A `See all` link in the panel header to `/groups/<id>/expenses` (all, `limit` 500, grouped under month headings like `December 2026`).
4. **Members** card and invite card (from M1).
5. `See activity` link to `/groups/<id>/activity`.

Expense detail page: description heading; `{amount}` large; `Paid by {payer}`; `{formatDate(occurredOn)}`; `Due {date}` when set; the split list (`{name}` and amount; payer's own share labelled `{name} (paid)`); `Added by {name}`; for the creator, `Edit expense` (link) as the `ActionBar` action and a `Delete expense` text button in the owe color. Delete uses `window.confirm('Delete this expense? It will be removed from balances.')`, toasts `Expense deleted`, then `window.location.assign('/groups/<id>')`. `notFound()` for missing or deleted expenses and non-members.

Activity page: heading `Activity`; one row per `describeEvent`, led by its `EventIcon`, with its details as smaller lines and `formatRelative(createdAt, now)`; empty: `Nothing here yet.`

- [ ] **Step 1: Write the failing E2E tests** in `balances.spec.ts`:
  - "balances follow expenses": Ana with placeholders Ben and Cy logs ₱300 equal → Balances shows `Ben owes you ₱100.00` and `Cy owes you ₱100.00`; logs an IOU where Ben paid ₱100 for Ana (`Paid by` Ben, `Who owes?` Ana) → `Ben owes you ₱100.00` disappears and Everyone has no Ana–Ben line.
  - "settled up after deleting": delete both expenses (accept the confirm) → `Walang utang! 🎉` and `You're all settled up` visible.
  - "activity shows the history": after the steps above, `/activity` shows `Ana added Samgyup (₱300.00)` and `Ana deleted Samgyup (₱300.00)`.
  - Update Task 8's "edits an expense" test to go through the detail page's `Edit expense` link.
- [ ] **Step 2: Run** `npm run e2e` — new tests fail.
- [ ] **Step 3: Implement** the pages with the Suspense + skeleton pattern; the detail and activity pages validate ids like `loadGroupOrNotFound` (non-UUID → `notFound()`).
- [ ] **Step 4: Run** all checks (`npm test`, lint, typecheck, build, `npm run e2e`) — pass.
- [ ] **Step 5: Commit** `feat: balances, expense pages and activity feed`

---

### Task 10: Home summary

**Files:**
- Modify: `src/app/(app)/page.tsx`
- Test: extend `tests/e2e/balances.spec.ts`

**Interfaces:**
- Consumes: Task 6 `getHomeSummary`.

UI (copy exact):
- Group rows (as in `docs/design/mockup.html`) keep the name and member count as the subtitle, and add the viewer's position: `You owe {amount}` and/or `You're owed {amount}`, or `Settled up` when both are empty.
- A **Friends** section under the groups, only when `friends` is non-empty: one row per friend, led by an `Avatar` keyed by their user id, with their name and `You owe {amount}` and/or `Owes you {amount}`, and the small note `Totals across your groups. Settle up inside each group.` with an `info` icon
- When the user has groups and every group is settled: `<SettledState />` above the list.
- Empty state for no groups stays as in M1.

- [ ] **Step 1: Write the failing E2E test** "home shows where you stand": after Ana logs ₱300 equal with Ben and Cy, `/` shows the group card with `You're owed ₱200.00`.
- [ ] **Step 2: Run** — fails.
- [ ] **Step 3: Implement.** `listGroupsForUser` stays for other callers or is removed if nothing else uses it (delete its tests with it).
- [ ] **Step 4: Run** all checks — pass.
- [ ] **Step 5: Commit** `feat: home summary with group and friend totals`

---

### Task 11: Leaving and removing members

**Files:**
- Modify: `src/features/members/service.ts`, `src/features/members/actions.ts`, `src/app/(app)/groups/[groupId]/page.tsx`, `src/app/(app)/groups/[groupId]/settings/page.tsx`
- Create: `src/app/(app)/groups/[groupId]/leave-group-button.tsx`, `src/app/(app)/groups/[groupId]/settings/remove-member-button.tsx`, `tests/e2e/leave.spec.ts`
- Test: `src/features/members/service.test.ts`, `src/features/groups/service.test.ts`

**Interfaces:**
- Consumes: Task 6 `isMemberSettled`, Task 4 `recordEvent`.
- Produces:
  ```ts
  export function leaveGroup(db: Db, input: { actorUserId: string; groupId: string }): Promise<void>;
  export function removeMember(db: Db, input: { actorUserId: string; groupId: string; memberId: string }): Promise<void>;
  export function leaveGroupAction(groupId: string): Promise<ActionResult<null>>;
  export function removeMemberAction(groupId: string, memberId: string): Promise<ActionResult<null>>;
  ```
- Rules (copy exact):
  - Leaving with any non-zero pairwise balance → `DomainError('INVALID', 'Settle up first. You can leave once your balance in this group is ₱0.')`
  - Removing a member with a non-zero balance → `DomainError('INVALID', '{name} still has a balance in this group. They can be removed once it's ₱0.')`
  - Admins only can remove; removing yourself → `DomainError('INVALID', 'Use Leave group to leave.')`; removing an admin is not allowed → `DomainError('INVALID', "Admins can't be removed.")`
  - Leaving and removing set `left_at = now()` in a transaction with a `member_left` / `member_removed` event. The name becomes free again (M1's partial unique index already ignores left members).
  - When the last admin leaves and other claimed active members remain, the earliest-joined of them becomes admin; the event payload carries `newAdminName`.
  - Someone who left and opens the invite link again joins as a new member (a new `group_members` row); their old row and history stay.
- UI:
  - Group page, at the bottom, for every member: `Leave group` button; confirm `Leave {group name}? You can rejoin later with the invite link.`; on success toast `You left {group name}` and `window.location.assign('/')`; errors in a toast.
  - Settings page, for admins: a `Remove` button on each non-admin member and placeholder; confirm `Remove {name} from the group?`; toast `Removed {name}`.

- [ ] **Step 1: Write the failing tests**
  - Service: "can't leave while owing", "can't leave while owed", "can leave when settled" (left_at set, event recorded), "last admin leaving promotes the earliest member", "removing a settled placeholder", "can't remove someone with a balance" (message with the name), "non-admin can't remove" → `FORBIDDEN`, "rejoining after leaving creates a new membership".
  - `listGroupsForUser` (or `getHomeSummary`) › "excludes groups the user left": set the user's own `left_at` → the group is gone from their list. (Closes the M1 gap where the test never set the user's own `left_at`.)
  - Task 5 › "a member who left still shows by name on old expenses": after leaving, `getExpenseDetail` for an old expense still lists their name.
  - E2E `leave.spec.ts` › "leave is blocked until settled": Ana and placeholder Ben; Ana logs an IOU where Ben paid for Ana ₱100 → `Leave group` shows `Settle up first. You can leave once your balance in this group is ₱0.`; delete the expense → `Leave group` → home page without the group.
- [ ] **Step 2: Run** `npm test` and `npm run e2e` — new tests fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** all checks — pass.
- [ ] **Step 5: Commit** `feat: leave group and remove members once settled`

---

## Not in this milestone

- Payments, confirm/reject, reversals, disputes UI (M3). The dispute columns exist and balances already skip disputed splits.
- Archiving, simplify-debts, "duplicate last month", CSV export (M5).
- Notifications, push, offline, PWA, TanStack Query (M4).
- Pagination beyond the limits above.
