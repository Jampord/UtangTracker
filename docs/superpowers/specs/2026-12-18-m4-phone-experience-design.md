# M4 Phone experience: design

Status: draft for approval, 2026-12-18. Builds on `docs/spec.md` (§8 Notifications and reminders, §10 Offline, §16 milestone 4, §18 known risks) and the M3 code on `master`. Where this document and the spec disagree, this document records the decision taken after the spec was written.

## Why

The barkada is using the app now (spec §16: invite after M3). They live on their phones, in Messenger. M4 makes the app behave like a phone app: it sits on the home screen, still shows balances when the signal drops, tells you when something needs you, and makes chasing a debt one tap ("Singil").

## Goals

- The app installs to the home screen on iPhone and Android with the right name and icon.
- Balances and recent entries you have looked at can be viewed with no connection.
- People hear about things that need them: an in-app notification list with an unread count, and Web Push on phones that allow it.
- Any balance where someone owes you has a Singil button that builds a reminder for Messenger.
- People whose debt is past its due date get reminded automatically.
- Every confirmation is an in-app dialog and every action answers with a toast.
- Leftovers planned for M4 elsewhere: the sign-in fields that reset on slow phones, the home-screen label check, screenshot comparison tests, the offline banner and the PWA icon set.

## Non-goals

- Saving changes made offline (spec §17 keeps offline writes out of v1).
- Email notifications. Per-event notification settings. Realtime updates.
- Anything from M5: simplify debts, "duplicate last month", archiving, CSV export.

## Anti-goals

These would make M4 a failure even if every test passed:

- Someone who signs out (or hands the phone to someone else) leaves their balances readable on that phone.
- A change made offline is quietly sent later, hours after the person gave up on it.
- A saved page shows old balances without saying they are old.
- A notification or reminder about money is sent to someone who isn't part of it, or tells someone about their own action.
- Singil names an expense the friend has already paid off.
- A reminder pushes the same person about the same debt more than once in a week.

## Approaches

1. **One branch for all of M4,** as in M1–M3. Rejected: one large PR, and Singil and install wait for push.
2. **The same build in two branches, merged in order.** Chosen. Branch A: install, offline viewing, Singil, confirmation dialogs and toasts, the sign-in fix. Branch B: notifications, push, due-date reminders, screenshot tests. B builds on A's service worker; otherwise they touch different files. The barkada gets Singil and install sooner, and each PR is about half the size.
3. **Serwist** for the service worker instead of writing it by hand. Rejected: it precaches the app's code for a faster offline start, but brings a build plugin and config to keep working with Turbopack and `cacheComponents`. That is more than "show my balances offline" needs.

Offline viewing in particular (spec §10 asks for a persisted TanStack Query cache):

- **Persisted TanStack Query cache:** rejected. Every screen reads its data in server components; this would mean moving every screen to client-side fetching.
- **Hand-written service worker that saves pages:** chosen.
- **Next 16.5 `experimental.useOffline`:** not used. It holds failed Server Actions and fires them when the connection returns, which breaks the anti-goal above (a payment confirmed hours later). It also can't load the app from cold with no signal. The app detects offline itself.

All of it keeps M1–M3's structure: services tested against PGlite, server actions for writes, server-rendered pages.

## Branch A: install, offline, Singil

Branch name `m4a-install-offline`.

### Install

- `app/manifest.ts` (Next's file convention): `name` and `short_name` "May Utang Ako?", `display: standalone`, `start_url: /`, background and theme colors from the paper tokens, icons 192, 512 and 512 maskable rendered from `docs/design/brand/icon.svg` (maskable keeps the notebook page inside the safe zone, per `docs/design.md`).
- **Install card** on the home screen, shown only when the app is not already running installed:
  - iPhone Safari: how to add it ("Tap Share, then Add to Home Screen").
  - Android Chrome: an "Install app" button using the browser's install prompt (`beforeinstallprompt`); hidden when the browser doesn't offer one.
  - Other browsers: not shown.
  - Dismissible; once dismissed it never comes back on that device (localStorage). *Builder's call made here:* home screen only, not every page.
  - In branch B the card's text adds that installing is what turns on notifications on iPhone.
- The home-screen label length (spec §18) goes into the QA checklist; if launchers cut it, `short_name` changes then.

### Offline viewing

- **Service worker** at `/sw.js`, hand-written, served with `Cache-Control: no-cache, no-store, must-revalidate` and `Content-Type: application/javascript` (Next PWA guide, "Securing your application"). Registered from the app layout in production builds only.
- **What it saves:**
  - App pages (GET navigations under the signed-in app: home, groups and everything under them): network first; on success, a copy goes in the page cache; with no network, the saved copy.
  - Pages reached by in-app links never pass through the service worker as a page load (Next fetches them as data). So after each in-app navigation, the app asks the service worker to fetch and save that page in the background, at most once per page every 5 minutes, only while online. *My call*; it costs one extra server render per navigation, acceptable for a few friends on Neon's free tier.
  - The page cache keeps the 50 most recently saved pages and drops the oldest.
  - Built files under `/_next/static/` and fonts: cache first (their names change with each build). They are not cleared when a new build deploys, because saved pages from the old build still need them to show with their styles and the saved-copy banner. Instead, saved pages and built files both expire 30 days after they were last saved or used. *My call*: offline copies survive deploys, and the cache can't grow without limit.
- **What it never saves:** anything not GET; `/api/*`; the receipt route (`/groups/*/payments/*/receipt`); `/sign-in`, `/verify`, `/join/*`, `/onboarding`; Next's data requests for in-app navigation (they depend on what the page already shows, so a saved one can't be replayed safely).
- **Offline with no saved copy:** a static `/offline` page, saved when the service worker installs: "This page hasn't been saved on this phone yet. Open it once while online." with a link home.
- **Tapping a link while offline:** a full page load instead of an in-app navigation, so the service worker can answer with the saved copy instead of an endless loader.
- **Offline banner** (`OfflineBanner` in `docs/design.md`): "You're offline. Changes need a connection." When the page on screen is a saved copy, the banner adds when it was saved ("Saved 2 hours ago", using the feed's relative-time rules), so old balances never pass as current. The service worker records the save time with each copy.
- **Offline detection:** `navigator.onLine` with the `online`/`offline` events, plus "this page came from the saved copies". Not `experimental.useOffline` (see Approaches).
- **Controls that change things are turned off while offline:** the action bar's primary button, every form's submit, and the payment, dispute, member and settings actions. Singil stays on, because it builds its message from what is already on the page.
- **Signing out clears everything saved:** the sign-out button deletes the page cache before signing out. On sign-in, the page cache is cleared too, so one person's pages never show for the next. Receipts are never saved, so they can't be read from the cache.

### Singil

- **Where:** on the group page, on each balance row where someone owes you; and on the home screen's per-friend totals. Not shown on a balance you owe, or for someone who left the group.
- **What it builds** (the design doc's money rule: drop `.00`):

  > Hi Ben! Singil lang 😅 You owe me ₱1,250 for Samgyup, Grab and 2 more in Barkada 2016. Details: https://…

  - Amount: the current pairwise balance in that group (spec §7), minus Ben's pending payments to you, the same way the payment form caps an amount. If his pending payments cover it all, there is no Singil button; the "Waiting for you" panel already asks you to confirm. *My call*: chasing someone for money they say they've sent, and that you haven't looked at, is the wrong nudge.
  - Expenses named: the ones since you and Ben were last even (below), newest first, up to two names, then "and N more". With one: "for Samgyup". If the balance comes only from payments being undone (no expense since last even), the "for …" part is left out.
  - Overdue: if any of those expenses has a due date before today (Manila), the message adds "(Samgyup was due Dec 10)", naming the earliest overdue one.
  - Link: if Ben has an account, the group page. If Ben is still a placeholder, the group's current invite link, so he can claim himself; if the group has no active invite link, the group page.
- **"Since last even"**, a pure function in `src/features/balances/`, written test-first:
  - Take every entry that counts between the two people in that group, per currency, with today's values: non-disputed shares on live expenses either one paid, confirmed payments either way, and reversals.
  - Order them by when they started counting: expenses by `created_at`, payments by `resolved_at` (or `created_at` when logged as confirmed), reversals by `created_at`.
  - Walk forward keeping the running balance. The last point where Ben owed you nothing is "last even". The expenses after it where Ben has a share you paid for are the list.
  - Disputed shares and deleted expenses are left out entirely, as in the balances.
- **Sending:** the phone's share sheet (`navigator.share`, with Messenger one tap away) when available; otherwise copy to the clipboard with the toast "Reminder copied. Paste it in Messenger." A cancelled share sheet is not an error.
- **Home screen, friend in several groups:** the button opens a menu of the groups where that friend owes you, one message per group (the home screen never adds up debts across groups, spec §2). With one group it goes straight to sharing.
- **Copy:** the button reads "Singil" with "Send reminder" next to it or as its accessible name, per spec §11.

### Confirmations and responses

Asked for during M4 design, 2026-12-18. Applies to every screen, old and new.

- **Every confirmation is an in-app dialog** (`ConfirmDialog`, built on the existing `AlertDialog`), never the browser's `confirm()`. Today four places use `confirm()`: delete expense, leave group, the payment actions (not received, cancel, undo), and the settings actions (new invite link, unlink, remove member). The dialog has the question as its title, the cost as its text (the wording `docs/design.md` already gives, e.g. "Undo this payment? Ben will owe you ₱500.00 again."), a Cancel button and an action button named for what happens ("Delete", "Undo payment"), red for destructive actions. Focus starts on Cancel. While the action runs, the action button shows it's busy and the dialog stays open; it closes on success.
- **Every action answers with a toast:** success repeats the verb ("Expense deleted", "Ben added"), failure gives the server's message ("This payment was already confirmed."). This covers actions that today answer only by the page changing (for example adding a placeholder) and server errors that today show as text in a form.
- **What stays under the field:** checks on what was typed (an empty name, an amount that can't be read, amounts that don't add up), because they point at the field to fix, and screen readers announce them with the field. *My call on where the line falls*: anything about one field stays under it; anything about the whole action is a toast.
- `docs/design.md` changes to match: the `ConfirmDialog` row drops "Simple confirms use the browser's `confirm()`", and the Writing section states the toast rule.

### Date fields

Asked for during M4 design, 2026-12-18. On a phone, the expense form's "Date" and "Due date (optional)" fields show the browser's own format ("12/16/2026"), have no calendar icon, can't easily be cleared, and don't match the mockup. The picker that opens when you tap them (the iPhone wheel, the Android calendar) is fine and stays.

- **Approaches:** (1) an app-drawn field with the browser's date input laid invisibly over it, so a tap still opens the phone's picker. Chosen. (2) Restyling the browser's field with CSS: rejected, because iPhone and Android ignore most of it and keep their own format. (3) Option 1 plus quick-pick chips (Today, Yesterday, In 1 week): rejected for now, because it adds two rows to a long form; it can come later.
- **What it looks like:** the input style from `docs/design.md` (12 px radius, `line` border, surface fill), a leading lucide `calendar` icon, the date as "Dec 16" this year and "Dec 16, 2025" otherwise (the design doc's date rule). An empty due date reads "None" in muted text. A set due date has a clear button (`x`, 44 px target, accessible name "Clear due date") that sets it back to none. The two fields stay side by side.
- **How it behaves:** the browser's `<input type="date">` covers the whole field with `opacity: 0`, so a tap opens the phone's own picker and screen readers read the real input with its label and value. On a computer, a click calls `showPicker()` where the browser has it. The field shows the focus ring when the input inside has focus, and the error border when the input is invalid.
- **Where:** one shared `DateField` component, used by the expense form (add and edit). No other screen picks dates.

### Sign-in on slow phones

Text typed into the email or code field before the page finishes loading is kept (today the fields reset when the page hydrates). How is left to the builder.

## Branch B: notifications, push, reminders

Branch name `m4b-notifications`. Starts from `master` after A is merged.

### Who is notified of what

Only members with an account who are still in the group. Never the person who did the action.

| Event | Who | *Notes* |
|---|---|---|
| Expense added | everyone with a share, and the payer | spec: "added to an expense" |
| Expense edited or deleted | everyone with a share before or after, and the payer | |
| Share disputed | the person who added the expense (or whoever can edit it, per M3) | spec §5 |
| Dispute withdrawn | the same person | |
| Payment logged by the payer (pending) | the recipient, "needs your confirmation" | |
| Payment logged by the recipient (confirmed at once) | the payer | *My call*: their balance changed without them |
| Payment confirmed / marked not received | the payer | |
| Payment undone | the payer | *My call*: their debt came back |
| Due-date reminder | the person who owes | below |

Not notified: payment cancelled (the recipient's "Waiting for you" item just disappears), disputes cleared by an edit (the edit notification covers it), group and member changes.

### In-app notifications

- **Table** `notifications` as in spec §14 (`id`, `user_id`, `group_id`, `type`, `payload` jsonb, `read_at`, `created_at`), plus `entity_type` and `entity_id` so a row links to its expense or payment, and an index on `(user_id, created_at)`.
- **Written in the same transaction** as the activity event for the change, so there is never a notification without its event or an event that missed its notifications. Recording the event and working out its recipients live together in one place, so a new event type can't forget its notifications.
- **Bell in the header**, beside the account button, with the unread count (accessible name "Notifications, 3 unread"). This replaces the bottom tab bar `docs/design.md` planned for M4: with a sticky action bar on every screen, a tab bar would stack two bars at the bottom of a small phone.
- **Notifications page** (`/notifications`): newest first, the latest 50, each row with the event icon, a sentence naming people and amounts ("Ana added you to Samgyup: your share is ₱640.00", "Ben paid you ₱500.00. Confirm it?"), the group name and the relative time. Tapping opens the expense or payment. Unread rows are marked. Opening the page marks everything read. Empty state: "Nothing yet. You'll hear here when someone adds you to an expense or pays you."
- **Push prompt** at the top of the notifications page (and once on the home screen after the install card is gone): "Turn on notifications" with one line on what you'll get. Phones only allow the permission prompt after a tap, so it is never asked on load. If the person has blocked it, the panel says how to allow it again in the browser or phone settings. On an iPhone not running installed, the panel points to installing first.

### Web Push

- `web-push` library with VAPID keys. One `push_subscriptions` row per device (spec §14). A subscription the push service reports as gone (404/410) is deleted.
- **Sent after the response**, never inside the transaction: the action finishes, then the pushes go out (Next's `after()`). A failed push never fails the action.
- Push text is the notification's sentence, with the group name as the title; tapping it opens the same link as the in-app row. Names and amounts show on the lock screen; that is the point.
- **Signing out** removes this device's subscription as well as the saved pages.
- **Drivers:** `PUSH_DRIVER=webpush` (production, previews) or `file` (local dev and E2E: writes each push under a git-ignored folder), like `EMAIL_DRIVER` and `RECEIPT_STORE`.

### Due-date reminders

- A Vercel Cron job once a day at 07:00 Manila (`0 23 * * *` UTC; Hobby plans run it within that hour) calls `/api/cron/due-reminders`, which checks the `Authorization: Bearer $CRON_SECRET` header Vercel sends and refuses anything else.
- **Who:** a person who owes someone in a group (pairwise balance minus their pending payments to that person > 0, spec §8), where at least one expense in the "since last even" list for that pair (Singil's rule) has a due date before today (Manila). The person needs an account and must still be in the group. *My call*: spec §8 read literally keeps reminding about an expense that was paid off while a newer debt remains, which is the Singil anti-goal again. Using the same rule means branch B reuses branch A's function, and the cron runs it per pair with an open balance.
- **Launch cutoff:** only expenses due on or after the day branch B goes live count as overdue for reminders (a fixed date in code, set when B merges). Debts already overdue before then never get an automatic reminder; Singil covers them. This avoids a burst of pushes about old debts on the first morning.
- **Pending payments:** a pair whose balance is covered by the debtor's pending payments gets no reminder; the step left is the recipient's.
- **When:** the first reminder from the day after the due date, then again only when 7 or more days have passed since the last reminder to that person about that pair in that group. The last reminder is read from the notifications table, so a missed day catches up and a double cron run sends nothing twice.
- **One per pair:** one reminder per person per group per creditor, not one per expense, naming the earliest overdue expense in the list: "Samgyup was due Dec 10. You owe Ana ₱1,250.00 in Barkada 2016." It links to the group. It is an in-app notification and a push.

### Screenshot tests

Playwright screenshot comparisons for the main screens (sign-in, home, group, expense, payment, notifications) in light and dark, with changing text (dates, times) masked. Baselines are made on Linux in CI, where the tests run, not on a developer's Windows machine. *Builder decides how baselines are updated.*

## Design doc and mockup

Before the screens, as in M2 and M3, `docs/design.md` and `docs/design/mockup.html` get frames for: the install card (iPhone and Android), the offline banner with the saved time, the `/offline` page, the Singil button and its group menu, the bell with a count, the notifications page (with unread rows, empty, and the push prompt in its allowed, blocked and "install first" states). The design doc's "a bottom tab bar is designed in M4" line is replaced by the bell.

## Testing

- **Unit, test-first:** "since last even" (partial payments, an undone payment, a disputed share, an expense added after being even, balance only from reversals); the Singil message (one name, two, more, overdue, placeholder link, no invite); who gets notified for each event, including "never yourself" and "not someone who left"; the due-reminder rule (day after, every 7 days, missed day, double run, balance paid off, disputed share).
- **E2E:** install manifest is valid; saved page opens offline with the banner and the saved time, and a never-opened page shows `/offline` (Playwright's offline mode); controls are off while offline; signing out clears saved pages; Singil copies the right message; a payment logged to you shows in notifications with the unread count, opening the list clears it; the cron route refuses a request without the secret and writes a reminder with it (file push driver).
- **Manual (`docs/qa-checklist.md`):** install on iPhone and Android, and the label isn't cut; push arrives on both phones (iPhone installed); offline viewing in airplane mode; Singil into Messenger on both phones.

## Setup you'll need to do

- Generate VAPID keys (`npx web-push generate-vapid-keys`) and add `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:` address) to `.env.local`, and in Vercel for Production and Preview, with `PUSH_DRIVER=webpush`.
- Add `CRON_SECRET` in Vercel (Production). Vercel only runs crons on the production deployment.
- All of these go in `.env.example`, the README's Vercel table and `src/env.ts` (required when the driver is `webpush`).

## Left to the builder

Route and component names, payload shapes, notification sentence wording within `docs/design.md`'s writing rules, how the sign-in fix works, how the page asks the service worker to save a page, and the order of tasks within each branch.
