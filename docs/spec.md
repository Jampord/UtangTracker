# May Utang Ako? — Product & Technical Spec

Status: agreed design, 2026-12-16. Implementation plans are written per milestone from this document.

## 1. What it is

A web app (installable PWA) where friend groups record who owes whom, split shared expenses, and settle up. Built for real use by the author's barkada and as a learning project.

- **Name:** May Utang Ako?
- **Tagline (English line under the name on splash/sign-in):** "Do I owe you?"
- **Home-screen label (`short_name`):** May Utang Ako?

## 2. Users and groups

- A person can belong to many groups. Typical group: 5–12 members, 2–3 who log entries, the rest mostly check balances.
- Every debt belongs to exactly one group. Balances are per group. The home screen shows totals per friend across groups, for display only; there is no cross-group netting. A 1-on-1 debt lives in a 2-person group.
- **Placeholder members:** any member can add a person who has no account yet ("Ben"). Entries can reference placeholders like any member.
- **Invites:** one invite link per group. Opening it → sign in → pick which unclaimed placeholder is you, or join as a new member. Claiming links the account to the placeholder and keeps its history.
- **Roles:** the group creator is admin. All members can add placeholders, expenses and payments. Only admins rename the group, remove members, revoke/regenerate the invite link, and archive the group.
- **Leaving:** a member can leave (or be removed) only when their balance in that group is zero.
- **Archive:** an archived group is read-only and stays visible in history.
- **Visibility:** every member sees every entry and balance in the group.

## 3. Money model

- Currency: PHP only in the UI for v1. Amounts are stored as `bigint` centavos, and every expense and payment carries a `currency` code (default `PHP`) so multi-currency can be added without a migration. Balances are computed per currency; no conversion.
- **One model for everything:** an *expense* has one payer and one or more *splits*. A simple IOU ("Ben owes me ₱500") is an expense with a single split.
- **Split types in v1:** equal (among selected members) and exact amounts.
- **Equal-split rounding:** `base = floor(total / n)`; the leftover `r` centavos go one each to the first `r` participants in member join order. The resulting amounts are stored on the splits, so the rule runs once, at write time.
- The payer can be one of the participants (their own share owes nothing).
- Optional **due date** on an expense.

## 4. Payments

- A payment moves money between two members of a group and reduces their **pairwise balance** (not a specific expense).
- Partial payments are allowed.
- Optional GCash/Maya **reference number** and optional **screenshot** (compressed on the device to WebP, ~1080px wide, then uploaded to Cloudinary; originals are never stored).
- **Status:** `pending` → `confirmed` or `rejected`.
  - Logged by the payer: pending until the recipient confirms.
  - Logged by the recipient ("Ben paid me"): confirmed immediately.
  - Rejected ("Payment not received"): never counts; the payer is notified.
- Only **confirmed** payments count toward balances. Pending payments are shown next to the balance, not inside it.
- A confirmed payment cannot be edited. It can be **reversed** by a new payment row that points to it (`reversal_of`) and cancels its effect.

## 5. Disputes

- The member who owes a split can dispute **their own share** only.
- A disputed split is excluded from balances. Other participants' shares still count.
- Resolution: the expense creator edits the expense (which clears disputes on the edited splits), or the disputer withdraws the dispute.
- The creator is notified when a share is disputed.

## 6. Editing, deleting, history

- The creator of an expense can edit or delete it. Deletes are soft (`deleted_at`).
- Every create/edit/delete/dispute/payment action writes an **activity event** with before/after values. Each group has an activity feed visible to all members.
- **Duplicate warning:** when saving an expense, warn if the same group has an expense with the same total created in the last 30 minutes ("Ana logged ₱3,200 at Samgyup 2 minutes ago. Same thing?").
- "Duplicate last month" button on an expense copies it with today's date (stand-in for recurring costs).

## 7. Balances and debt simplification

- Balances are **always computed from entries**, never stored.
- For members A and B in a group, per currency:
  - `owes(A→B)` = sum of A's non-disputed split amounts on non-deleted expenses paid by B, minus A's confirmed payments to B (reversals subtract their effect).
  - `net(A,B) = owes(A→B) − owes(B→A)`; the positive side is shown.
- **Simplify debts:** group setting, off by default. When on, settle-up suggestions use the minimum set of transfers that clears everyone's net position. Underlying entries do not change; payments are still pairwise.

## 8. Notifications and reminders

- In-app notification list with an unread badge.
- Web Push (VAPID). On iPhone this needs the PWA installed to the home screen (iOS 16.4+).
- No email notifications in v1 (email is used only for sign-in).
- **Singil button:** builds a reminder message for the user to copy into Messenger, e.g. "Hi Ben! Singil lang 😅 You owe me ₱1,250 for Samgyup + Grab. Details: <link>". Mentions the due date when one has passed.
- **Due-date reminders:** a daily Vercel Cron job (morning, Asia/Manila). If an expense's due date has passed and the borrower still owes the payer in that group (pairwise net > 0), push a reminder the day after the due date, then every 7 days while that balance stays positive.

Events that notify: added to an expense, share disputed/withdrawn, expense edited/deleted where you have a share, payment logged to you (needs confirmation), payment confirmed/rejected, due-date reminder.

## 9. Sign-in

- Better Auth with email sign-in through Resend.
- One email contains both a **magic link** and a **6-digit code**. The code exists because an iPhone home-screen PWA does not share storage with Safari, so a tapped link would sign in Safari instead of the installed app.
- Long sessions: about 60 days, extended on use.
- Only signed-in members create entries. Placeholders cannot act until claimed.

## 10. Offline

- v1: the app shell is cached by a service worker and the TanStack Query cache is persisted (IndexedDB), so balances and recent entries can be viewed offline. Creating or changing entries requires a connection; an offline banner says so.
- Entry IDs (expenses, splits, payments) are UUIDs generated on the client, so a write queue for full offline sync can be added later without schema changes.

## 11. Language and copy

English is the primary language. Taglish appears only in the places below, always with an English line next to it, never as the only explanation:

| Where | Text | English shown with it |
|---|---|---|
| App name, splash, sign-in | May Utang Ako? | "Do I owe you?" |
| Reminder button | Singil | "Send reminder" |
| Reminder message pasted into Messenger | "Hi Ben! Singil lang 😅 You owe me ₱1,250 for…" | Rest of the message is English |
| Toast when a payment is confirmed | "Bayad na! ✅" | "Payment confirmed" |
| Empty state when all settled | "Walang utang! 🎉" | "You're all settled up" |

Any new Taglish copy must follow the same rule.

## 12. Visual direction

Usability first, in the style of clean fintech apps: clear hierarchy, large readable amounts, standard mobile patterns, mobile-first layout. Barkada personality comes from accents: warm colors, friendly empty states and light humor in non-critical places. Money figures stay crisp and serious.

## 13. Tech stack

| Concern | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript |
| UI | Tailwind CSS, shadcn/ui |
| Forms / validation | React Hook Form, Zod |
| Client data | TanStack Query (refetch on focus/reconnect, persisted cache) |
| Database | Neon Postgres (scales to zero, wakes on request) |
| ORM | Drizzle |
| Auth | Better Auth (email link + code) |
| Email | Resend |
| Images | Cloudinary (free tier; device-side compression) |
| Hosting / cron | Vercel (Hobby), Vercel Cron |
| Push | Web Push with VAPID keys |
| Tests | Vitest (unit, test-first for money logic), Playwright (E2E) |
| CI | GitHub Actions: lint, typecheck, tests on every push |

No realtime connection. Freshness comes from refetch on focus plus Web Push for important events. Realtime (e.g. Pusher/Ably) can be added later if the feed feels stale.

## 14. Data model (sketch)

Better Auth owns its tables (`user`, `session`, `account`, `verification`). App tables:

- **group**: `id`, `name`, `simplify_debts` (bool, default false), `archived_at`, `created_by_user_id`, `created_at`
- **group_member**: `id`, `group_id`, `user_id` (nullable = placeholder), `display_name`, `role` (`admin` | `member`), `joined_at`, `claimed_at`, `left_at`. Unique `(group_id, user_id)` when `user_id` is set.
- **group_invite**: `id`, `group_id`, `token` (unique), `created_by_member_id`, `created_at`, `revoked_at`
- **expense**: `id` (client UUID), `group_id`, `payer_member_id`, `description`, `total_centavos` (bigint), `currency` (char 3, default `PHP`), `split_type` (`equal` | `exact`), `occurred_on`, `due_on` (nullable), `created_by_member_id`, `created_at`, `updated_at`, `deleted_at`
- **expense_split**: `id`, `expense_id`, `member_id`, `amount_centavos` (bigint), `disputed_at` (nullable), `dispute_reason` (nullable). Unique `(expense_id, member_id)`. Splits must sum to the expense total.
- **payment**: `id` (client UUID), `group_id`, `from_member_id`, `to_member_id`, `amount_centavos`, `currency`, `status` (`pending` | `confirmed` | `rejected`), `reference_no`, `proof_public_id` (Cloudinary), `note`, `reversal_of_payment_id` (nullable), `created_by_member_id`, `created_at`, `resolved_at`
- **activity_event**: `id`, `group_id`, `actor_member_id`, `type`, `entity_type`, `entity_id`, `payload` (jsonb, before/after), `created_at`
- **notification**: `id`, `user_id`, `group_id`, `type`, `payload` (jsonb), `read_at`, `created_at`
- **push_subscription**: `id`, `user_id`, `endpoint` (unique), `p256dh`, `auth`, `created_at`

## 15. Testing, CI, backups

- **Vitest, test-first** for all money logic: equal/exact splits, leftover centavos, pairwise netting, disputed-share exclusion, payment statuses and reversals, debt simplification.
- **Playwright** journeys: sign up and claim a placeholder; log a split expense; pay and confirm; dispute a share.
- **GitHub Actions:** lint, typecheck, unit tests on every push; Vercel preview deployments per branch.
- **Backups:** CSV export per group (expenses, splits, payments); weekly `pg_dump` from GitHub Actions to private storage.
- Sentry is added once friends are using the app.

## 16. Milestones

1. **Foundation:** project setup, CI, database, sign-in (link + code), groups, invite link, placeholders and claiming.
2. **Core ledger:** expenses (IOU, equal, exact), balances, activity feed, edit and soft delete, duplicate warning.
3. **Payments and trust:** payments with confirm/reject, partial payments, reference number and screenshot, reversals, disputes. **Invite the barkada after this milestone.**
4. **Phone experience:** PWA install, offline viewing, Web Push, in-app notifications, Singil button, due-date reminders via cron.
5. **Extras:** simplify-debts setting, "duplicate last month", group archiving, CSV export and backups.

## 17. Not in v1

Multi-currency in the UI, shares/percentage and itemized splits, multiple payers, automatic recurring expenses, realtime updates, offline writes, email notifications, cross-group netting, debts outside groups, native mobile apps.

Passkeys (Face ID or fingerprint) to replace the email code after the first sign-in. Not needed while sessions last 60 days and extend on use, so revisit if friends find signing in a hassle. A short PIN was considered and set aside: it can be guessed, and a long one with a lockout is no easier than a password.

## 18. Known risks

- **Home-screen label length:** "May Utang Ako?" is 14 characters; some launchers cut labels around 12. Check on real iPhone and Android devices in milestone 4.
- **iOS push** works only after the PWA is installed to the home screen; the app should prompt iPhone users to install.
- **Neon cold start:** the first request after idle takes about a second.
- **Wrong placeholder claimed:** admins can unlink a claimed placeholder.
