# M3 Payments and trust: design

Status: draft for approval, 2026-12-17. Builds on `docs/spec.md` (§4 Payments, §5 Disputes, §7 Balances, §16 milestone 3) and the M2 code on `master`. Where this document and the spec disagree, this document records the decision taken after the spec was written.

## Why

After this milestone the barkada gets invited (spec §16). Friends will only use the app if they believe its numbers. M3 is about that trust: money paid back is recorded and agreed by both sides, nobody can make someone else's debt vanish on their own, and anyone can question a share they think is wrong without the whole expense being thrown out.

## Goals

- Members record payments between two people in a group, in full or in part, with an optional GCash/Maya reference number and an optional receipt screenshot.
- A payment logged by the person paying waits for the recipient to confirm it or mark it not received. A payment logged by the recipient counts at once.
- The recipient can undo a confirmed payment.
- The member who owes a share can dispute it. The share leaves the balances until the dispute is withdrawn or the expense is fixed.
- Pending payments and open disputes that need someone's action are easy to find without notifications (those come in M4).
- Two M2 gaps are closed before friends arrive: a group left with no admin, and accessibility checks on the M2 screens.

## Non-goals

- Notifications, push, Singil (M4). In M3 the activity feed and the "Waiting for you" list stand in for them.
- Simplify debts, archiving, CSV export (M5).
- Editing a payment. Paying for a specific expense. Paying ahead (paying more than is owed). Payments between groups.
- Reading receipts automatically (OCR).

## Anti-goals

These would make M3 a failure even if every test passed:

- A balance changes and the feed doesn't say who changed it and why.
- A receipt screenshot can be opened by someone who isn't in the group.
- One person makes money they're owed or money they owe disappear without the other person's action, except where the rules below say so on purpose (recipient-logged payments, recipient undo).
- A dispute or pending payment gets stuck with nobody able to act on it.

## Approaches

1. **M2's structure on one branch, with receipts uploaded through the app's server.** Chosen. Payments and disputes are services tested against PGlite, server actions for writes, server-rendered pages. The phone shrinks the image, the server action checks membership and uploads it to Cloudinary as private, so the Cloudinary secret stays on the server. A shrunk receipt (about 100–300 KB) fits well inside Next.js's 1 MB default for a server action's body.
2. **Same, with the phone uploading straight to Cloudinary** using a signature from the server. Rejected: it saves server bandwidth that doesn't matter at barkada scale, adds a step, and leaves orphaned uploads when someone gives up halfway.
3. **Two branches, payments then disputes.** Rejected: both change the balance math, the leave check and the "Waiting for you" list, so splitting means touching those twice.

## Decisions

### Payments

- **Who logs:** only the two people involved, the payer or the recipient. Nobody records a payment between two other people.
- **Status when logged:**
  - Logged by the payer: `pending` until the recipient confirms (`confirmed`) or marks it not received (`rejected`).
  - Logged by the recipient: `confirmed` at once.
  - Paid to a placeholder (someone who hasn't joined): `confirmed` at once, because nobody can confirm for them.
- **Cancelling:** the payer can cancel their own pending payment (status `cancelled`). It never counted, and the row and feed entry stay as history. `cancelled` is a fourth status beyond the spec's three.
- **Amount:** more than ₱0 and at most what the payer currently owes the recipient in that group, minus the payer's pending payments to that recipient. The form starts filled with that amount. If nothing is owed, there is nothing to pay and the form says so. The same cap applies when the recipient logs it. Confirming a pending payment is never blocked by the cap, because the money already moved.
- **What counts:** only confirmed payments, minus their reversals. Pending payments show next to the balance ("₱500.00 waiting for Ana to confirm"), never inside it.
- **Undo:** a confirmed payment can't be edited. It can be undone by a reversal: a new confirmed payment row with `reversal_of_payment_id` pointing at it, which cancels its effect. Only the recipient can undo, with no confirmation from the payer. While the recipient is still a placeholder, the person who logged the payment can undo it instead. A payment can be undone once, and a reversal can't be undone. A payment can't be undone once the payer has left the group, because that would put a debt on someone who is gone ("Ben has left the group, so this payment can't be undone.").
- **People who left:** can't be a party to a new payment.
- **Fields:** reference number optional (up to 40 characters, trimmed), note optional (up to 140), screenshot optional (one per payment).
- **Double tap:** the payment id is a client UUID and creating twice returns the first, as with expenses.
- **Races:** confirm, reject, cancel and undo only act on a payment in the expected state. The loser of a race gets a plain message ("This payment was already confirmed.").

### Receipt screenshots

- **On the phone:** the image is drawn to a canvas at most 1080 px wide and exported as WebP. Some iPhone Safari versions can't encode WebP and quietly return PNG; in that case export JPEG at quality 0.8 instead and let Cloudinary convert it to WebP on upload, so the stored image is always WebP and the original is never kept (spec §4).
- **When:** a screenshot is attached when the payment is logged, in the same submit. It can't be added or replaced later.
- **Upload:** through a server action that checks the person is in the group and is a party to the payment, accepts only `image/webp` or `image/jpeg` up to 1 MB, and uploads to Cloudinary as a private asset under a per-group folder. The payment stores the returned `proof_public_id`.
- **Viewing:** members only. The app serves the image from its own route (for example `/groups/[groupId]/payments/[paymentId]/receipt`), which checks group membership on every request and then streams the image from Cloudinary, with `Cache-Control: private`. The Cloudinary address never reaches the browser, so there is no link to leak. This is a stronger version of the "link that expires after about an hour" we discussed, and needs no paid Cloudinary feature.
- **Drivers:** `RECEIPT_STORE=cloudinary` (production and previews) or `file` (local dev and E2E, writes under a git-ignored folder), like `EMAIL_DRIVER`. Cloudinary needs `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, required when the store is `cloudinary`. They go in `.env.example` and the README's Vercel table for Production and Preview.

### Disputes

- **Who:** only the member who owes a share disputes it, and only their own. Not a placeholder, not the payer of that expense, and not someone who created the expense (they can edit it).
- **Payer left:** a share on an expense whose payer has left the group can't be disputed, because the dispute would change a balance with someone who is gone ("Ana has left the group, so this share can't be disputed.").
- **Reason:** required, 1–140 characters. The expense page shows the share as "Disputed by Ben" with the reason.
- **Effect:** the disputed share leaves the balances. Other shares still count (spec §5; the M2 balance math already does this).
- **Resolving:**
  - The disputer withdraws it, and the share counts again.
  - Or the expense is edited. A dispute clears only when that person's share amount changes or they're taken off the expense. Edits to the description, date or someone else's share keep it. (Today `updateExpense` deletes and reinserts every split, which clears all disputes; M3 changes that.)
- **Who can edit an expense:** the person who added it. If they have left the group, the payer can edit it instead, as long as the payer is a signed-in member still in the group. Only the person who added an expense can delete it.

### Leaving and removing

A member can't leave or be removed while:

- any pairwise balance is not zero (M2 rule, now including confirmed payments),
- a pending payment to or from them exists,
- an open dispute exists on their own share, or on an expense they paid.

The last rule keeps someone from looking settled while an argument is open, and makes sure every open dispute still has someone who can edit the expense.

### Where people see what needs them

- **"Waiting for you"** panel at the top of the group page, and per group on the home page, listing:
  - payments to you waiting for your confirmation, with Confirm and Not received,
  - open disputes on expenses you can edit, linking to the expense.
- Under the balance, a line for each of your own pending payments ("₱500.00 waiting for Ana to confirm").
- A rejected payment shows in the feed and on the payment's page. In M4 it also notifies the payer.
- Payments appear in a Payments panel on the group page (latest five, newest first, with See all), next to Expenses, and each opens a payment page with its status, reference, note, receipt and the actions the viewer may take.

### Activity feed

New entries, each with the amounts and names in the payload: payment logged, confirmed, marked not received, cancelled, undone; share disputed (with the reason), dispute withdrawn, dispute cleared by an edit. Payment entries link to the payment page.

### Copy

Follows `docs/design.md`'s Writing section. Fixed by the spec: the toast when a payment is confirmed is **"Bayad na! ✅"** with **"Payment confirmed"** under it (spec §11). Everything else is plain English, buttons say what happens and toasts repeat the verb ("Payment recorded", "Payment cancelled", "Payment undone", "Share disputed", "Dispute withdrawn"). Confirmations name the cost: "Undo this payment? Ben will owe you ₱500.00 again."

### M2 gaps closed here

- **No admin left:** when the last admin leaves and only placeholders remain, the group has no admin. Fix: when someone joins or claims a placeholder in a group with no active admin, they become admin, and the feed says so.
- **Accessibility tests** visit the M2 and M3 screens (group, expense form, expense detail, activity, home, payment form, payment page) in both themes.

## Data model

- New table `payments`, as in spec §14: `id` (client UUID), `group_id`, `from_member_id`, `to_member_id`, `amount_centavos` (bigint, > 0), `currency` (char 3, default `PHP`), `status` (`pending` | `confirmed` | `rejected` | `cancelled`), `reference_no`, `proof_public_id`, `note`, `reversal_of_payment_id` (unique where set), `created_by_member_id`, `created_at`, `resolved_at`. Checks: amount positive, from ≠ to.
- A reversal row copies the original's from, to, amount and currency, is `confirmed`, and is subtracted from the payments that count. That keeps the balance rule readable: confirmed payments minus their reversals.
- `expense_splits.disputed_at` and `dispute_reason` already exist.
- Balance math: `owes(A→B)` = A's non-disputed shares on B's live expenses − A's confirmed payments to B + reversals of those payments, per currency (spec §7). The pure function in `src/features/balances/compute.ts` gains payments, test-first.

## Testing

- Unit, test-first: balances with confirmed, pending, rejected, cancelled and reversed payments; the amount cap with pending payments; placeholder rules; dispute clearing only on the changed share; every permission rule above; each leave blocker.
- E2E (spec §15 journeys plus M3's own): pay and confirm; mark not received; recipient records a payment; undo; pay a placeholder; dispute and withdraw; dispute cleared by an edit; payer edits after the creator left; receipt upload and view (file store), and a non-member gets 404 on the receipt route; leave blocked by a pending payment.

## Setup you'll need to do

- Create a Cloudinary account (free tier) and add its three keys to `.env.local`, and in Vercel for Production and Preview, with `RECEIPT_STORE=cloudinary`.

## Left to the builder

Route names, component breakdown, event payload shapes, the exact layout of new screens within `docs/design.md` (the plan adds M3 frames to the mockup first, as M2 did), and the order of tasks.
