# M3 Payments and Trust Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Members record payments between two people (partial allowed, optional reference number and private receipt screenshot), the recipient confirms or rejects payer-logged payments and can undo confirmed ones, members dispute their own share of an expense, and the group and home pages show what is waiting for each person, so the barkada can be invited.

**Architecture:** Same layering as M2. Money math stays pure in `src/features/balances/compute.ts`, test-first. Payments and disputes are service functions taking `(db, input)` and throwing `DomainError`, tested against PGlite. Writes go through server actions in `runAction`; pages are async server components inside `<Suspense fallback={<PageSkeleton />}>`. Balances are still computed from rows: confirmed payments minus their reversals join the split debts. Receipts go phone → server action → receipt store (Cloudinary private, or a file store in dev/E2E) and are served only through an app route that checks membership.

**Tech Stack:** Everything from M2 (Next.js 16.5, React 19, TypeScript strict, Tailwind 4, shadcn/ui on base-ui, Zod 4, React Hook Form, Better Auth, Drizzle + node-postgres, Neon, Vitest + PGlite, Playwright). New: `cloudinary` (Node SDK, server only).

**Spec:** `docs/superpowers/specs/2026-12-17-m3-payments-trust-design.md` (approved; it wins where it refines the spec), with `docs/spec.md` §4, §5, §7, §11, §14, §15, §16. Design: `docs/design.md` and `docs/design/mockup.html`.

## Global Constraints

Everything in the M1 and M2 plans' Global Constraints still holds. In addition:

- Payment statuses: `pending`, `confirmed`, `rejected`, `cancelled`. Only `confirmed` payments, minus their reversals, count toward balances.
- Only the payer or the recipient logs a payment. Payer-logged → `pending`. Recipient-logged → `confirmed`. Recipient is a placeholder (no `user_id`) → `confirmed`.
- Amount: `amountSchema` from M2, and at most what the payer owes the recipient now (pairwise net, PHP) minus the payer's pending payments to that recipient. Confirming is never blocked by this cap.
- Undo: only the recipient; while the recipient is a placeholder, the member who logged it. Once per payment; reversals can't be undone; blocked once the payer has left the group.
- Reversal row: same `from`, `to`, `amount`, `currency` as the original, `status = 'confirmed'`, `reversal_of_payment_id` = original id.
- Payment ids are client UUIDs; creating with an existing id for the same group and creator returns the existing payment.
- Reference number: trimmed, empty → null, at most 40 characters. Note: trimmed and collapsed, empty → null, at most 140. Dispute reason: trimmed and collapsed, 1–140 characters, required.
- Who can dispute: the member who owes the share, only their own, not when they created the expense or paid it, not when the expense's payer has left.
- A dispute clears only when that member's share amount changes or they are removed from the expense.
- Who can edit an expense: its creator; if the creator has left, the payer when the payer is an active signed-in member. Only the creator deletes.
- A member can't leave or be removed while: any pairwise balance is non-zero, a pending payment to or from them exists, or an open dispute exists on their own share or on a live expense they paid.
- Receipts: stored as WebP, at most 1080 px wide, at most 1,000,000 bytes on upload, `image/webp` or `image/jpeg` only (checked by magic bytes on the server). Cloudinary assets are `type: 'private'` under folder `receipts/<groupId>`. The Cloudinary address never reaches the browser.
- Taglish added in M3 is only the confirm toast from spec §11: **"Bayad na! ✅"** with **"Payment confirmed"** as its description.
- Never require Cloudinary variables at build time: `RECEIPT_STORE` unset means receipts are off and the screenshot field is hidden.

## Review Focus

1. **Two taps or two people at once.** Double tap on Record creates one payment; Confirm in one tab and Cancel in another leaves exactly one outcome and the loser gets "This payment was already confirmed." (or the matching word). Pinned in Task 4.
2. **Paying more than is owed, counting pending.** Ben owes Ana ₱500 with ₱300 pending to her: the most he can record is ₱200.00, and a pending payment never moves the balance. Pinned in Tasks 3 and 4.
3. **Receipts that aren't what they claim, or reach the wrong person.** A text file renamed `.webp`, a 1.5 MB image, a member of another group opening the receipt URL: rejected or 404; a signed-out visitor is sent to sign-in. Never the image. Pinned in Task 7.
4. **Editing a disputed expense.** Changing only the description keeps Ben's dispute; changing Ben's share or removing him clears it and the feed says so; changing Cy's share keeps Ben's. Pinned in Task 5.
5. **People who left.** No payment to or from them, no undo of a payment they made, no dispute on an expense they paid, and the payer can edit once the creator has left. Pinned in Tasks 4 and 5.

---

## File Structure

```
src/features/balances/compute.ts                 + debtsFromPayments, payableCentavos (Task 1)
src/db/schema/app.ts                             + payments table, payment_status enum (Task 2)
src/features/activity/events.ts                  + payment, dispute and admin event types (Task 2)
src/features/balances/service.ts                 payments in pairs, pending lines, getPayables (Task 3)
src/features/payments/input.ts                   paymentInputSchema (Task 4)
src/features/payments/service.ts                 create/confirm/reject/cancel/undo/get/list (Task 4)
src/features/expenses/disputes.ts                disputeShare, withdrawDispute (Task 5)
src/features/expenses/service.ts                 edit rights, dispute-preserving update (Task 5)
src/features/members/service.ts                  leave blockers (Task 6)
src/features/invites/service.ts                  admin when none is left (Task 6)
src/features/waiting/service.ts                  listWaiting, waiting counts (Task 6)
src/lib/receipts/store.ts                        ReceiptStore, file + Cloudinary drivers (Task 7)
src/lib/receipts/sniff.ts                        sniffImageType (Task 7)
src/lib/receipts/compress.ts                     compressReceipt (browser) (Task 7)
src/app/(app)/groups/[groupId]/payments/[paymentId]/receipt/route.ts   (Task 7)
docs/design.md, docs/design/mockup.html          M3 frames (Task 8)
src/features/payments/actions.ts                 server actions (Task 9)
src/app/(app)/groups/[groupId]/payments/new/{page,payment-form}.tsx   (Task 9)
src/app/(app)/groups/[groupId]/payments/[paymentId]/{page,payment-actions}.tsx (Task 9)
src/app/(app)/groups/[groupId]/payments/page.tsx                     all payments (Task 9)
src/app/(app)/groups/[groupId]/payment-list.tsx                      Payments panel (Task 9)
src/features/expenses/dispute-actions.ts         server actions (Task 10)
src/app/(app)/groups/[groupId]/expenses/[expenseId]/dispute-controls.tsx (Task 10)
src/app/(app)/groups/[groupId]/waiting-panel.tsx (Task 10)
tests/e2e/helpers/payments.ts, tests/e2e/{payments,disputes}.spec.ts
```

---

### Task 1: Balance math with payments (pure, test-first)

**Files:**
- Modify: `src/features/balances/compute.ts`
- Test: `src/features/balances/compute.test.ts`

**Interfaces:**
- Consumes: `Debt`, `PairBalance`, `netPairs` (M2).
- Produces:
  - `type CountedPayment = { fromMemberId: string; toMemberId: string; amountCentavos: number; currency: string; isReversal: boolean }`
  - `debtsFromPayments(rows: CountedPayment[]): Debt[]` — a payment A→B becomes `{ from: B, to: A }` (it cancels A's debt), a reversal A→B becomes `{ from: A, to: B }`. Callers pass confirmed rows only.
  - `payableCentavos(pairs: PairBalance[], fromMemberId: string, toMemberId: string, currency: string, pendingCentavos: number): number` — what `from` owes `to` in that currency minus `pendingCentavos`, never below 0.

- [ ] **Step 1: Write the failing tests** in `compute.test.ts`, ids `a`, `b`, `c`:
  - "a payment reduces what the payer owes": splits give `a` owes `b` 50000; payment a→b 20000 → `netPairs([...debts, ...debtsFromPayments(p)])` equals `[{ debtor: 'a', creditor: 'b', amountCentavos: 30000, currency: 'PHP' }]`.
  - "paying in full settles the pair": payment 50000 → `[]`.
  - "a reversal restores the debt": payment 20000 plus its reversal → back to 50000.
  - "payments in another currency don't mix": a payment in `USD` leaves the PHP pair at 50000 and adds a USD pair with `b` owing `a`.
  - "payable subtracts pending payments": pair a owes b 50000, pending 30000 → `payableCentavos(pairs, 'a', 'b', 'PHP', 30000)` is 20000; pending 60000 → 0; reversed direction (`'b', 'a'`) → 0.
- [ ] **Step 2: Run** `npm test -- src/features/balances/compute.test.ts`. Expected: FAIL, `debtsFromPayments` is not exported.
- [ ] **Step 3: Implement** both functions in `compute.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS, and the M2 tests in the file still pass.
- [ ] **Step 5: Commit** `feat: count payments and reversals in balance math`

---

### Task 2: Payments table and event types

**Files:**
- Modify: `src/db/schema/app.ts`, `src/features/activity/events.ts`, `src/features/activity/describe.ts` (exhaustive switch only; copy comes in Task 10)
- Create: migration via `npm run db:generate`
- Test: `src/features/activity/record.test.ts`, new `src/db/schema/payments.test.ts`

**Interfaces:**
- Produces:
  - `paymentStatus = pgEnum('payment_status', ['pending', 'confirmed', 'rejected', 'cancelled'])`
  - `payments` table with columns from the design doc's Data model, Drizzle names `id` (uuid, no default), `groupId`, `fromMemberId`, `toMemberId`, `amountCentavos` (bigint number), `currency` (char 3, default `'PHP'`), `status`, `referenceNo`, `proofPublicId`, `note`, `reversalOfPaymentId` (self reference), `createdByMemberId`, `createdAt`, `resolvedAt`. Constraints: `payments_amount_positive` (`> 0`), `payments_distinct_members` (`from <> to`), unique index `payments_reversal_uq` on `reversal_of_payment_id` where not null, index `payments_group_idx` on `(group_id, created_at)`.
  - `type PaymentSnapshot = { fromName: string; toName: string; amountCentavos: number; currency: string }`
  - New `ActivityEvent` members: `payment_recorded` `{ payment: PaymentSnapshot; status: 'pending' | 'confirmed' }`, `payment_confirmed` | `payment_rejected` | `payment_cancelled` | `payment_undone` `{ payment: PaymentSnapshot }`, `share_disputed` `{ description: string; name: string; amountCentavos: number; currency: string; reason: string }`, `dispute_withdrawn` | `dispute_cleared` `{ description: string; name: string }`, `admin_assigned` `{ name: string }`.
  - `ActivityEntityType` gains `'payment'`.

- [ ] **Step 1: Write the failing tests**
  - `payments.test.ts` › "rejects a payment to yourself": inserting a row with `fromMemberId === toMemberId` rejects.
  - › "allows one reversal per payment": a second row with the same `reversalOfPaymentId` rejects.
  - `record.test.ts` › "records a payment event": `recordEvent(tx, { type: 'payment_recorded', entityType: 'payment', ... })` stores the payload unchanged.
- [ ] **Step 2: Run** `npm test -- src/db src/features/activity`. Expected: FAIL (no `payments` export).
- [ ] **Step 3: Implement** the table and types, run `npm run db:generate`, and add `describe.ts` cases returning `{ text: '', details: [] }` placeholders so the switch stays exhaustive (Task 10 writes the copy).
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: payments table and payment, dispute and admin events`

---

### Task 3: Balances read payments

**Files:**
- Modify: `src/features/balances/service.ts`
- Test: `src/features/balances/service.test.ts`

**Interfaces:**
- Consumes: Task 1, Task 2's `payments`.
- Produces:
  - `pairsByGroup` counts confirmed payments and reversals (internal).
  - `GroupBalances.viewer.pendingOut: Array<Money & { paymentId: string; toName: string }>` — the viewer's own pending payments, oldest first.
  - `getPayables(db: Db, input: { actorUserId: string; groupId: string }): Promise<Array<{ memberId: string; name: string; direction: 'pay' | 'receive'; maxCentavos: number; currency: string }>>` — for each active member with a non-zero pair with the viewer, the most that can be recorded (`pay`: viewer owes them; `receive`: they owe viewer), using `payableCentavos` with the payer's pending payments; entries with `maxCentavos` 0 are dropped.
  - `payableBetween(db: Db, groupId: string, fromMemberId: string, toMemberId: string, currency: string): Promise<number>` — used by Task 4 inside its transaction.

- [ ] **Step 1: Write the failing tests** (insert payment rows directly):
  - "a confirmed payment lowers the balance": Ana paid ₱300 split with Ben (Ben owes 15000), confirmed payment Ben→Ana 5000 → Ana's `owed` is `[{ name: 'Ben', amountCentavos: 10000 }]`.
  - "pending, rejected and cancelled payments don't count": one of each, 5000 each → still 15000; Ben's `pendingOut` lists only the pending one, with `toName: 'Ana'`.
  - "a reversed payment counts again": confirmed 5000 plus its reversal → 15000.
  - "payables subtract pending": Ben has 5000 pending to Ana → Ben's `getPayables` is `[{ name: 'Ana', direction: 'pay', maxCentavos: 10000 }]`; Ana's is `[{ name: 'Ben', direction: 'receive', maxCentavos: 10000 }]`.
  - "home summary counts payments": confirmed 15000 → Ana's home group shows no `owedToYou`.
- [ ] **Step 2: Run** `npm test -- src/features/balances`. Expected: FAIL.
- [ ] **Step 3: Implement.** One query for confirmed payment rows per group (join the original for reversals' `isReversal`), passed through `debtsFromPayments` before `netPairs`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS (M2 balance tests unchanged).
- [ ] **Step 5: Commit** `feat: balances count confirmed payments and show pending ones`

---

### Task 4: Payment service

**Files:**
- Create: `src/features/payments/input.ts`, `src/features/payments/service.ts`
- Test: `src/features/payments/input.test.ts`, `src/features/payments/service.test.ts`

**Interfaces:**
- Consumes: Task 3 `payableBetween`, `requireMembership`, `recordEvent`.
- Produces:
  - `type PaymentInput = { id: string; fromMemberId: string; toMemberId: string; amount: string; referenceNo: string; note: string }` and `paymentInputSchema` (Zod, same messages as `amountSchema`; reference `Use 40 characters or fewer.`, note `Use 140 characters or fewer.`).
  - `type PaymentStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled'`
  - `createPayment(db, input: { actorUserId: string; groupId: string; data: unknown; proofPublicId: string | null }): Promise<{ id: string; status: PaymentStatus }>`
  - `confirmPayment`, `rejectPayment`, `cancelPayment`: `(db, input: { actorUserId: string; groupId: string; paymentId: string }) => Promise<void>`
  - `undoPayment(db, input: same): Promise<{ reversalId: string }>`
  - `type PaymentDetail = { id: string; from: { id: string; name: string }; to: { id: string; name: string }; amountCentavos: number; currency: string; status: PaymentStatus; undone: boolean; isReversal: boolean; referenceNo: string | null; note: string | null; hasProof: boolean; recordedBy: string; createdAt: string; resolvedAt: string | null; can: { confirm: boolean; reject: boolean; cancel: boolean; undo: boolean } }`
  - `getPaymentDetail(db, input: { actorUserId: string; groupId: string; paymentId: string }): Promise<PaymentDetail>` — NOT_FOUND "Payment not found." for other groups and non-UUID ids.
  - `type PaymentListItem = { id: string; fromName: string; toName: string; amountCentavos: number; currency: string; status: PaymentStatus; undone: boolean; createdAt: string }`
  - `listPayments(db, input: { actorUserId: string; groupId: string; limit?: number }): Promise<PaymentListItem[]>` — newest first, reversal rows excluded (their original shows `undone: true`).
  - `getProofLocation(db, input: { actorUserId: string; groupId: string; paymentId: string }): Promise<string | null>` — the `proofPublicId` for members, NOT_FOUND otherwise.

- [ ] **Step 1: Write the failing tests.** Setup: Ana (creator), Ben (joined), Cy (placeholder); Ana paid ₱300 equal among Ana, Ben, Cy (Ben and Cy owe 10000 each).
  - "payer-logged payments wait": Ben records Ben→Ana ₱40 → `status: 'pending'`; Ana's balance with Ben still 10000.
  - "recipient-logged payments count": Ana records Ben→Ana ₱40 → `confirmed`; Ben owes 6000.
  - "payments to a placeholder count": after Ana owes Cy (Cy paid ₱100 IOU logged by Ana), Ana records Ana→Cy ₱100 → `confirmed`.
  - "only the payer or recipient records": a fourth joined member, Dee, records Ben→Ana → `rejects.toThrow('You can only record a payment you made or received.')`.
  - "caps at what's owed minus pending": Ben has ₱40 pending; recording ₱70 → `rejects.toThrow("More than what's owed. The most you can record is ₱60.00.")`; when nothing is payable → `"There's nothing owed between you two right now."`.
  - "double submit returns the first": same `id` twice → one row, same result.
  - "people who left can't be paid": a settled member leaves; recording to them → `"That person isn't in this group anymore."`.
  - "confirm, reject, cancel act once": Ana confirms → `confirmed`, `resolvedAt` set; confirming again → `rejects.toThrow('This payment was already confirmed.')`; Ben cancelling it → `'This payment was already confirmed.'`. A second pending one: Ana rejects → balance unchanged, Ben cancelling → `'This payment was already marked not received.'`.
  - "only the recipient confirms or rejects; only the recorder cancels": Ben confirming his own → `'Only the person who received this payment can do that.'`; Ana cancelling Ben's → `'Only the person who recorded this payment can cancel it.'`.
  - "undo restores the debt": Ana undoes a confirmed ₱40 → Ben owes 10000 again; second undo → `'This payment was already undone.'`; Ben undoing → `'Only the person who received this payment can undo it.'`; undoing a pending one → `'Only confirmed payments can be undone.'`.
  - "undo is blocked once the payer left": Ben pays in full, Ana confirms, Ben leaves; Ana undoes → `'Ben has left the group, so this payment can't be undone.'`.
  - "the recorder undoes while the recipient is a placeholder": Ana→Cy payment above; Ana undoes → ok.
  - "every action writes one event": after record, confirm, reject, cancel and undo, `activity_events` has one row per action with the matching type and `payment.amountCentavos`.
  - "detail and list": `getPaymentDetail` for Ana on Ben's pending → `can: { confirm: true, reject: true, cancel: false, undo: false }`; `listPayments` excludes reversal rows and marks the original `undone: true`; another group's id → NOT_FOUND.
  - `input.test.ts`: `referenceNo: '  '` → null; 41 characters → `'Use 40 characters or fewer.'`; note collapses spaces.
- [ ] **Step 2: Run** `npm test -- src/features/payments`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Create runs in one transaction: validate parties are active members, compute the cap with `payableBetween` on `tx`, insert, record the event; wrap a unique-violation catch around the whole transaction for the double submit (M2 ruling). State changes use `update ... where status = 'pending'` (or, for undo, the insert of the reversal row hitting `payments_reversal_uq`) and map zero rows or the violation to the "already" messages.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: record, confirm, reject, cancel and undo payments`

---

### Task 5: Disputes and expense edit rights

**Files:**
- Create: `src/features/expenses/disputes.ts`
- Modify: `src/features/expenses/service.ts` (`updateExpense`, `getExpenseDetail`, `ExpenseDetail`)
- Test: `src/features/expenses/disputes.test.ts`, `src/features/expenses/service.test.ts`

**Interfaces:**
- Produces:
  - `disputeShare(db, input: { actorUserId: string; groupId: string; expenseId: string; reason: string }): Promise<void>`
  - `withdrawDispute(db, input: { actorUserId: string; groupId: string; expenseId: string }): Promise<void>`
  - `ExpenseDetail.splits[]` gains `disputeReason: string | null`; `ExpenseDetail` gains `viewerCanDispute: boolean`, `viewerHasDispute: boolean`. `canEdit` follows the new edit rule.

- [ ] **Step 1: Write the failing tests.** Setup: Ana creates Samgyup ₱300 equal among Ana, Ben, Cy (joined).
  - "a member disputes their own share": Ben disputes with reason `'  I   skipped dessert '` → split has `disputedAt` set and `disputeReason: 'I skipped dessert'`; Ana's balances no longer include Ben's share; one `share_disputed` event.
  - "dispute rules": empty reason → `"Say what's wrong with your share."`; 141 characters → `'Use 140 characters or fewer.'`; Ana (creator and payer) → `'You added this expense, so edit it instead.'`; a member without a share → `"You don't have a share in this expense."`; disputing twice → `'You already disputed this share.'`; the payer has left (Cy logs "Ben owes me ₱50", Ben pays ₱50 and Cy confirms, Cy leaves; Ben disputes that IOU) → `'Cy has left the group, so this share can't be disputed.'`.
  - "withdraw counts the share again": Ben withdraws → `disputedAt` null, balance restored, one `dispute_withdrawn` event; withdrawing with no dispute → `'There's no dispute to withdraw.'`.
  - `service.test.ts` › "an edit keeps disputes on unchanged shares": Ben disputes; Ana edits only the description → Ben's dispute and reason remain.
  - › "changing the disputed share clears it": Ana switches to exact with Ben 5000 → dispute cleared, one `dispute_cleared` event with `name: 'Ben'`; removing Ben from the split also clears it.
  - › "changing someone else's share keeps the dispute": Ben disputes, Ana changes Cy's exact amount and Ana's so the total holds, Ben's stays the same → still disputed.
  - › "the payer edits once the creator left": Ben logs ₱200 paid by Cy, split equally between Ben and Cy; Cy records Ben's ₱100 payment; Ben leaves; Cy's `getExpenseDetail` shows `canEdit: true` and `updateExpense` succeeds; Cy's `deleteExpense` → `'Only the person who added this expense can change it.'`.
- [ ] **Step 2: Run** `npm test -- src/features/expenses`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `updateExpense`, read the current splits before deleting, and copy `disputedAt` and `disputeReason` onto new splits with the same `memberId` and `amountCentavos`; record `dispute_cleared` for each disputed member whose split changed or vanished, in the same transaction. Edit rights: creator active → creator only; creator left → payer if active with a `user_id`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: dispute your own share; edits clear only changed disputes`

---

### Task 6: Leave blockers, waiting list, admin when none is left

**Files:**
- Modify: `src/features/members/service.ts`, `src/features/invites/service.ts`, `src/features/balances/service.ts` (`HomeSummary.groups[].waitingCount`)
- Create: `src/features/waiting/service.ts`
- Test: `src/features/members/service.test.ts`, `src/features/invites/service.test.ts`, `src/features/waiting/service.test.ts`

**Interfaces:**
- Produces:
  - `leaveBlocker(db: Db, groupId: string, memberId: string): Promise<'balance' | 'pending_payment' | 'open_dispute' | null>` in `members/service.ts`, replacing the `isMemberSettled` calls in `leaveGroup` and `removeMember`.
  - Messages for leaving: balance → M2's `'Settle up first. You can leave once your balance in this group is ₱0.'`; `'You have a payment waiting to be confirmed or cancelled.'`; `'There's an open dispute on an expense you're part of. It needs to be withdrawn or fixed first.'`. For removing, M2's balance wording and `'{name} has a payment waiting to be confirmed or cancelled.'`, `'{name} has an open dispute on an expense. It needs to be withdrawn or fixed first.'`.
  - `type WaitingItem = { kind: 'confirm_payment'; paymentId: string; fromName: string; amountCentavos: number; currency: string; createdAt: string } | { kind: 'dispute'; expenseId: string; description: string; disputerName: string; reason: string }`
  - `listWaiting(db, input: { actorUserId: string; groupId: string }): Promise<WaitingItem[]>` — pending payments to the viewer, oldest first, then open disputes on live expenses the viewer can edit (Task 5 rule).
  - `HomeSummary.groups[].waitingCount: number`.

- [ ] **Step 1: Write the failing tests**
  - members › "can't leave with a pending payment": Ben owes Ana ₱100 and records a pending ₱100; Ana deletes the expense, so Ben's balance is ₱0; Ben leaving and Ana removing Ben both fail with the pending-payment messages. When a balance and a pending payment both exist, the balance message wins.
  - › "can't leave with an open dispute on your share", › "can't leave with an open dispute on an expense you paid": both blocked with the dispute messages, and allowed after withdrawal.
  - invites › "joining a group with no admin makes you admin": Ana (only admin) leaves with only placeholder Cy left; Ben joins as new member → role `admin`, one `admin_assigned` event; same through `claimPlaceholder`.
  - waiting › "lists payments to confirm and disputes to fix": Ana sees Ben's pending payment and Cy's dispute on Ana's expense; Ben sees neither; after Ana confirms, the payment leaves the list; `getHomeSummary` for Ana shows `waitingCount: 2` then 1.
- [ ] **Step 2: Run** `npm test -- src/features/members src/features/invites src/features/waiting`. Expected: FAIL.
- [ ] **Step 3: Implement.** `leaveBlocker` runs on the transaction like M2's settled check.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: leave blockers, waiting list, admin for groups left without one`

---

### Task 7: Receipt storage and the receipt route

**Files:**
- Create: `src/lib/receipts/store.ts`, `src/lib/receipts/sniff.ts`, `src/lib/receipts/compress.ts`, `src/app/(app)/groups/[groupId]/payments/[paymentId]/receipt/route.ts`
- Modify: `src/env.ts`, `.env.example`, `.gitignore` (`.e2e-receipts/`), `playwright.config.ts` (`RECEIPT_STORE: "file"`, `RECEIPT_DIR: ".e2e-receipts"`), `next.config.ts` (`experimental.serverActions.bodySizeLimit: '2mb'`), `package.json` (`cloudinary`)
- Test: `src/lib/receipts/store.test.ts`, `src/lib/receipts/sniff.test.ts`, `src/env.test.ts`

**Interfaces:**
- Produces:
  - env: `RECEIPT_STORE: z.enum(['cloudinary', 'file']).optional()`, `RECEIPT_DIR` default `'.e2e-receipts'`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` optional; refine: all three required when `RECEIPT_STORE === 'cloudinary'` (message `'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are required when RECEIPT_STORE=cloudinary'`).
  - `MAX_RECEIPT_BYTES = 1_000_000`
  - `sniffImageType(bytes: Uint8Array): 'image/webp' | 'image/jpeg' | null` — `RIFF....WEBP` or `FF D8 FF`.
  - `type ReceiptStore = { put(input: { groupId: string; paymentId: string; bytes: Uint8Array }): Promise<string>; get(publicId: string): Promise<{ bytes: Uint8Array; contentType: 'image/webp' } | null> }`
  - `getReceiptStore(): ReceiptStore | null` — null when `RECEIPT_STORE` is unset; throws `'File receipt store is not allowed in production'` for `file` when `VERCEL_ENV === 'production'`. The Cloudinary driver uploads with `type: 'private'`, `folder: 'receipts/<groupId>'`, `public_id: <paymentId>`, `format: 'webp'`, and reads through `cloudinary.utils.private_download_url(publicId, 'webp', { expires_at: now + 60 })` fetched on the server.
  - `prepareReceipt(file: File | null): Promise<Uint8Array | null>` (server, in `store.ts`) — null for no file; `'That image is too big. Try a screenshot instead of a photo.'` over the limit; `'Use a screenshot or photo (JPEG or WebP).'` when `sniffImageType` is null.
  - `compressReceipt(file: File): Promise<Blob>` (browser) — `createImageBitmap`, at most 1080 px wide, `canvas.toBlob('image/webp', 0.8)`; when the blob's type isn't `image/webp`, `image/jpeg` at 0.8; one retry at 0.6 when over `MAX_RECEIPT_BYTES`.
  - Route `GET`: signed-out visitors never reach it (the M2 proxy redirects them to sign-in; `requireUser()` inside the route is the backstop), non-member → 404 (via `getProofLocation`), no proof → 404, else the bytes with `Content-Type: image/webp`, `Cache-Control: private, max-age=3600`.

- [ ] **Step 1: Write the failing tests**
  - `sniff.test.ts`: WebP and JPEG headers recognized; `Buffer.from('hello world')` → null; a PNG header → null.
  - `store.test.ts` (file driver in a temp dir): put then get returns the same bytes; get of an unknown id → null; `getReceiptStore` with nothing set → null; `file` with `VERCEL_ENV=production` throws; `prepareReceipt` with 1,000,001 bytes → the too-big message, with text bytes → the type message.
  - `env.test.ts`: `RECEIPT_STORE=cloudinary` without keys → the Cloudinary message; unset → parses.
- [ ] **Step 2: Run** `npm test -- src/lib/receipts src/env.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Read `node_modules/next/dist/docs/` on route handlers and `serverActions.bodySizeLimit` first. The store module is server-only (`import 'server-only'`).
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run build`. Expected: PASS, and the build passes with no Cloudinary variables set.
- [ ] **Step 5: Manual check (only if Cloudinary keys are in `.env.local`):** a scratch script puts a small WebP and gets it back. Record the result in the ledger; skip with a note if there are no keys.
- [ ] **Step 6: Commit** `feat: private receipt storage and member-only receipt route`

---

### Task 8: M3 design frames

**Files:**
- Modify: `docs/design/mockup.html`, `docs/design.md`

- [ ] **Step 1: Add frames to the mockup**, light and dark, at 390 px: payment form (direction "I paid" / "I received", person, amount prefilled, reference, note, screenshot picker, `Record payment` in the action bar); payment page in each state (pending as payer with `Cancel payment`, pending as recipient with `Confirm payment` in the action bar and `Not received`, confirmed with `Undo payment` for the recipient, rejected, cancelled, undone, with and without a receipt); group page with the "Waiting for you" panel, a pending line under the balance, and a Payments panel; balance rows with `Pay` / `Record payment`; expense detail with a disputed share, the `Dispute my share` form and `Withdraw dispute`; home group row with "2 waiting for you".
- [ ] **Step 2: Update `docs/design.md`:** `EventIcon` gains `banknote` (recorded), `circle-check` (confirmed), `circle-x` (not received, cancelled), `undo-2` (undone), `flag` (disputed), `flag-off` (withdrawn, cleared), `shield` (admin assigned); Writing gains the M3 toasts and confirmations: "Payment recorded", "Bayad na! ✅" / "Payment confirmed", "Marked as not received", "Payment cancelled", "Payment undone", "Share disputed", "Dispute withdrawn"; "Mark this payment as not received? It won't count toward balances."; "Undo this payment? {payer} will owe you {amount} again."; "Cancel this payment?".
- [ ] **Step 3: Check** the mockup in a browser in both themes at 390 px; nothing overflows at 360 px.
- [ ] **Step 4: Commit** `docs: M3 screens in the mockup and design system`

---

### Task 9: Payment screens

**Files:**
- Create: `src/features/payments/actions.ts`, the payment pages and components listed in File Structure, `tests/e2e/helpers/payments.ts`, `tests/e2e/payments.spec.ts`, `tests/e2e/fixtures/receipt.png` (small real PNG)
- Modify: `src/app/(app)/groups/[groupId]/page.tsx`, `balances-card.tsx` (pending lines, `Pay` / `Record payment` links), `src/components/flash.tsx` (`flashToast(message: string, description?: string)`)

**Interfaces:**
- Consumes: Tasks 3, 4, 7, 8.
- Produces: actions `recordPaymentAction(groupId: string, formData: FormData)` (fields from `PaymentInput` plus optional `receipt` file; `prepareReceipt`, then `store.put` before `createPayment`), `confirmPaymentAction`, `rejectPaymentAction`, `cancelPaymentAction`, `undoPaymentAction` (each `(groupId: string, paymentId: string)`), all revalidating `/`, the group, its payments and the payment page. Routes `/groups/[groupId]/payments/new?with=<memberId>` (preselects that person and direction from `getPayables`), `/groups/[groupId]/payments/[paymentId]`, `/groups/[groupId]/payments`.

- [ ] **Step 1: Write the failing E2E tests** in `payments.spec.ts` (Ana and Ben in two contexts, Ana paid ₱300 split with Ben):
  - "pay and confirm": Ben taps `Pay` on "You owe Ana" → form shows ₱150.00 → changes to 50 → `Record payment` → toast "Payment recorded" → balance line "₱50.00 waiting for Ana to confirm"; Ana sees it under "Waiting for you", opens it, `Confirm payment` → toast "Bayad na! ✅" with "Payment confirmed" → "Ben owes you ₱100.00".
  - "not received": Ana taps `Not received`, accepts the confirm → toast "Marked as not received"; balance unchanged; Ben's pending line is gone.
  - "recipient records a payment": Ana taps `Record payment` on "Ben owes you" → ₱150 → settled state shows.
  - "undo": after a confirmed payment, Ana taps `Undo payment`, accepts → toast "Payment undone" → balance back.
  - "receipt is private": Ben records with `receipt.png` attached → payment page shows the image (`img` with alt "Receipt"); a third user who isn't in the group opens the receipt URL → 404.
  - "too much": typing ₱200 → "More than what's owed. The most you can record is ₱150.00."
  - "pay a placeholder": Ana owes placeholder Cy (Cy paid an IOU Ana logged); Ana records paying Cy → counts at once, no Waiting item.
  - "leaving waits for a pending payment": Ben records a pending payment for his whole share, Ana deletes the expense, Ben taps `Leave group` → "You have a payment waiting to be confirmed or cancelled."
- [ ] **Step 2: Run** `npm run e2e -- payments`. Expected: FAIL.
- [ ] **Step 3: Implement** following the Task 8 frames and M2's UI patterns (Global Constraints). The screenshot field shows only when `getReceiptStore()` is not null. The form compresses with `compressReceipt` before submit and keeps one payment id per form instance. Not received, cancel and undo use `window.confirm` with the Task 8 copy.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: payment screens with confirm, not received, cancel and undo`

---

### Task 10: Disputes on screen, waiting panels, feed copy

**Files:**
- Create: `src/features/expenses/dispute-actions.ts`, `dispute-controls.tsx`, `waiting-panel.tsx`, `tests/e2e/disputes.spec.ts`
- Modify: expense detail and edit pages (notice listing open disputes: "Ben disputed their share: “I skipped dessert”. Changing Ben's share clears the dispute."), group page (Waiting panel at the top when not empty), home page (`waitingCount` line "{n} waiting for you"), `src/features/activity/describe.ts`, activity page `EventIcon` map
- Test: `src/features/activity/describe.test.ts`, `tests/e2e/disputes.spec.ts`

**Interfaces:**
- Consumes: Tasks 5, 6, 8.
- Produces: `disputeShareAction(groupId: string, expenseId: string, reason: string)`, `withdrawDisputeAction(groupId: string, expenseId: string)`.

- [ ] **Step 1: Write the failing tests**
  - `describe.test.ts`: `payment_recorded` pending → "Ben recorded a ₱50.00 payment to Ana"; confirmed by the recipient → "Ana recorded a ₱50.00 payment from Ben"; `payment_confirmed` → "Ana confirmed Ben's ₱50.00 payment"; `payment_rejected` → "Ana marked Ben's ₱50.00 payment as not received"; `payment_cancelled` → "Ben cancelled a ₱50.00 payment to Ana"; `payment_undone` → "Ana undid Ben's ₱50.00 payment"; `share_disputed` → text "Ben disputed their share of Samgyup (₱100.00)", details `['“I skipped dessert”']`; `dispute_withdrawn` → "Ben withdrew the dispute on Samgyup"; `dispute_cleared` → "Ana's edit cleared Ben's dispute on Samgyup"; `admin_assigned` → "Ben is now an admin".
  - E2E › "dispute and withdraw": Ben opens Samgyup, `Dispute my share`, reason, `Dispute share` → toast "Share disputed", share shows "Disputed by Ben"; Ana's balance drops Ben's share and her "Waiting for you" lists the dispute; Ben `Withdraw dispute` → toast "Dispute withdrawn", balance back.
  - E2E › "an edit clears the dispute": Ben disputes; Ana's edit page shows the notice; Ana changes Ben's share → detail no longer shows the dispute; activity shows "Ana's edit cleared Ben's dispute on Samgyup".
- [ ] **Step 2: Run** `npm test -- src/features/activity`, `npm run e2e -- disputes`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: disputes on screen, waiting panels and payment feed entries`

---

### Task 11: Accessibility coverage and setup docs

**Files:**
- Modify: `tests/e2e/a11y.spec.ts`, `README.md` (Fill in table and the Vercel table: `RECEIPT_STORE`, three `CLOUDINARY_*` for Production and Preview; `RECEIPT_STORE=file` locally), `.env.example`, `docs/qa-checklist.md` (record a payment with a receipt on both phones)

- [ ] **Step 1: Write the failing tests:** axe (no serious or critical violations) in light and dark on the group page with balances, waiting panel and payments, the expense form, expense detail with a disputed share, activity, home, payment form, and a pending payment page.
- [ ] **Step 2: Run** `npm run e2e -- a11y`. Expected: new pages fail or pass; any violation found is fixed in this task (record each as a ruling if the fix changes the Task 8 design).
- [ ] **Step 3: Update the docs** above.
- [ ] **Step 4: Run** the full gate: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `test: accessibility checks on M2 and M3 screens; receipt setup docs`
