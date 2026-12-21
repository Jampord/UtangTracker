# M4 Branch A: Install, Offline, Singil Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app installs to the home screen, shows pages you've opened when there's no signal (saying how old they are), builds Singil reminders for Messenger, uses in-app dialogs for every confirmation and toasts for every action's answer, and keeps what people type into sign-in on slow phones.

**Architecture:** Same layering as M2/M3. Singil's "since last even" walk and message are pure functions in `src/features/singil/`, test-first; a service loads each pair's entries and builds messages for the group page and the home screen. Offline is a hand-written service worker in `public/sw.js` (network first for app pages, cache first for built files), a small client bridge that asks it to save pages after in-app navigation, and an offline context that drives the banner and turns off buttons that call the server. No `experimental.useOffline`.

**Tech Stack:** Everything from M3 (Next.js 16.5 with `cacheComponents`, React 19, TypeScript strict, Tailwind 4, shadcn/ui on base-ui, sonner, Drizzle, Vitest + PGlite, Playwright). No new runtime dependencies. Icon PNGs are rendered once with Playwright's Chromium (already a dev dependency).

**Spec:** `docs/superpowers/specs/2026-12-18-m4-phone-experience-design.md` (approved; branch A sections and "Confirmations and responses"), with `docs/spec.md` §10, §11, §18. Design: `docs/design.md`, `docs/design/mockup.html`. Read `node_modules/next/dist/docs/app/guides/progressive-web-apps.md` and `.../api-reference/file-conventions/metadata/manifest.md` before Tasks 6 and 7.

## Global Constraints

Everything in the M1–M3 plans' Global Constraints still holds. In addition:

- Branch: `m4a-install-offline` (exists; the design doc is its first commit).
- Do not enable `experimental.useOffline`. Writes must never be queued and replayed.
- Service worker at `/sw.js`, headers `Content-Type: application/javascript; charset=utf-8` and `Cache-Control: no-cache, no-store, must-revalidate`. Registered only when `process.env.NODE_ENV === 'production'`.
- The service worker never stores: non-GET requests; `/api/*`; any path matching `/groups/*/payments/*/receipt`; `/sign-in`, `/verify`, `/join/*`, `/onboarding`; requests with an `RSC` header or `_rsc` query parameter.
- Page cache: at most 50 pages; pages and built files expire 30 days after they were saved or last used.
- Saved copies carry their save time; the banner reads "You're offline. Changes need a connection." and, on a saved copy, adds "Saved {formatRelative(savedAt, now)}." (lowercase relative text, e.g. "Saved 2 hours ago.").
- Sign-out and sign-in both delete every cache the service worker made.
- Singil copy (spec §11, exact): message starts `Hi {debtorName}! Singil lang 😅 You owe me {amount}`; amounts drop `.00` (`₱1,250`, `₱1,250.50`); the button shows "Singil" with "Send reminder" visible next to it; clipboard toast "Reminder copied. Paste it in Messenger."
- Singil amount = pairwise balance − the debtor's pending payments to you; no button when that is ≤ 0, or when the debtor has left.
- Every confirmation uses `ConfirmDialog`; `window.confirm` appears nowhere in `src/`. Focus starts on the dismiss button.
- Toast rule: every successful action toasts the verb; failures toast the server's message; "Something went wrong. Try again." is always a toast. Errors about one field stay under it (`FieldError`). Single-field forms (new group, rename, add placeholder, onboarding name, dispute reason, join's new name, sign-in) keep their server errors under that field.

## Review Focus

1. **Paid off, then new debt.** Ben paid Samgyup in full, then owes for Grab: Singil names only Grab, never Samgyup. Pinned in Task 3 (`names only expenses after the last even point`).
2. **Partial payments and undo.** Ben paid half of Samgyup: the walk never reaches even, so Samgyup stays named; Ana undoes a full payment: the expenses come back. Pinned in Task 3.
3. **Pending payment covers the debt.** Ben owes ₱300 with ₱300 pending to Ana: no Singil button on her group page or home row. Pinned in Task 4.
4. **Old build, saved page.** A page saved before a deploy still opens offline with its styles and the "Saved …" line after the new service worker activates. Pinned in Task 7 (`saved page survives a new service worker`).
5. **Someone else on the same phone.** After sign-out, opening a saved group URL offline shows `/offline`, not Ana's balances. Pinned in Task 7.

---

## File Structure

```
docs/design.md, docs/design/mockup.html, docs/qa-checklist.md       (Task 1)
src/components/confirm-dialog.tsx                                   ConfirmDialog (Task 2)
tests/e2e/helpers/confirm.ts                                        confirmInDialog (Task 2)
src/lib/money.ts, src/lib/dates.ts                                  formatMoneyShort, formatShortDate (Task 3)
src/features/singil/walk.ts                                         sinceLastEven (Task 3)
src/features/singil/message.ts                                      buildSingilMessage (Task 3)
src/features/singil/service.ts                                      getGroupSingils, getHomeSingils (Task 4)
src/components/singil-button.tsx                                    SingilButton (Task 5)
src/app/manifest.ts, public/icons/*.png, scripts/render-icons.mjs   (Task 6)
src/app/(app)/install-card.tsx                                      InstallCard (Task 6)
public/sw.js                                                        service worker (Task 7)
src/lib/offline/sw-bridge.tsx                                       registration + save after navigation (Task 7)
src/lib/offline/clear.ts                                            clearSavedPages (Task 7)
src/app/offline/page.tsx                                            static offline page (Task 7)
src/lib/offline/offline-context.tsx                                 OfflineProvider, useIsOffline, useSavedAt (Task 8)
src/components/offline-banner.tsx                                   OfflineBanner (Task 8)
src/components/ui/button.tsx                                        offlineOk prop (Task 8)
src/app/sign-in/sign-in-form.tsx                                    keep pre-hydration typing (Task 9)
src/components/date-field.tsx                                       DateField (Task 10)
tests/e2e/{singil,install,offline,confirm}.spec.ts
```

---

### Task 1: Design frames and QA checklist

**Files:**
- Modify: `docs/design.md`, `docs/design/mockup.html`, `docs/qa-checklist.md`

- [ ] **Step 1: Update `docs/design.md`.**
  - `ConfirmDialog` row: "Every confirmation. Title is the question, text is the cost, a dismiss button (focus starts here) and an action button named for what happens, red when destructive. Stays open and busy while the action runs; closes on success." Remove "Simple confirms … use the browser's `confirm()`".
  - Writing section: add the toast rule from Global Constraints, and the dialog copy table from Task 2 Step 3.
  - `OfflineBanner` row: add the "Saved 2 hours ago." line and that it sits above the header.
  - New rows: `InstallCard` (iPhone text "Tap Share, then Add to Home Screen.", Android "Install app" button, close button "Not now"), `SingilButton` (label "Singil" over "Send reminder" in 13 px muted; on home with several groups it opens a menu titled "Remind {name} about").
  - Navigation paragraph: replace "A bottom tab bar is designed in M4…" with "Notifications get a bell in the header in M4 (branch B); there is no bottom tab bar, because the sticky action bar already holds the bottom of the screen."
- [ ] **Step 2: Add mockup frames** in light and dark: ConfirmDialog (delete expense, undo payment), install card (iPhone, Android), offline banner (live and saved copy), `/offline` page, group page with Singil on an owed row next to "Record payment" at 360 px wide, home friend row with Singil and its group menu.
- [ ] **Step 3: Add QA rows** to `docs/qa-checklist.md`: install on iPhone (Safari → Add to Home Screen) and Android (Install app), and the home-screen label "May Utang Ako?" isn't cut (spec §18; if cut, note the launcher); airplane mode opens a visited group with the banner and saved time; a never-visited page shows the offline page; Singil opens Messenger from the share sheet on both phones and the pasted message reads correctly.
- [ ] **Step 4: Commit** `docs: M4 branch A screens in the mockup and design system`

---

### Task 2: Confirmation dialogs and toasts everywhere

**Files:**
- Create: `src/components/confirm-dialog.tsx`, `tests/e2e/helpers/confirm.ts`, `tests/e2e/confirm.spec.ts`
- Modify: `delete-expense-button.tsx`, `leave-group-button.tsx`, `payments/[paymentId]/payment-actions.tsx`, `waiting-actions.tsx` (uses `usePaymentAction`), `settings/settings-actions.tsx`, `expenses/expense-form.tsx`, `payments/payment-form.tsx`, `join/[token]/join-form.tsx`, `groups/new/new-group-form.tsx`, `add-placeholder-form.tsx`, every E2E spec that calls `page.once('dialog', …)` (`balances`, `expenses`, `join`, `leave`, `payments`)

**Interfaces:**
- Produces:
  ```ts
  type ConfirmDialogProps = {
    trigger: React.ReactElement;          // rendered through AlertDialogTrigger's render prop
    title: string;
    description: string;
    actionLabel: string;
    dismissLabel?: string;                // default 'Cancel'
    destructive?: boolean;
    onConfirm: () => Promise<boolean>;    // true closes the dialog; false keeps it open
  };
  export function ConfirmDialog(props: ConfirmDialogProps): React.ReactElement
  ```
  `onConfirm` callers toast inside it (success verb or `result.error`). While it runs, the action button is disabled with `aria-busy`.
- `tests/e2e/helpers/confirm.ts`: `confirmInDialog(page: Page, actionLabel: string): Promise<void>` — waits for `getByRole('alertdialog')`, clicks the named button, waits for the dialog to close.

- [ ] **Step 1: Write the failing E2E** `confirm.spec.ts`:
  - "delete asks in an in-app dialog": on an expense page, click Delete → `getByRole('alertdialog')` has title "Delete this expense?" and text "It will be removed from balances."; the focused element is the "Cancel" button; Cancel closes it and the expense is still there; Delete again → `confirmInDialog(page, 'Delete')` → toast "Expense deleted".
  - "no browser confirm anywhere": `page.on('dialog', () => { throw new Error('browser dialog') })` while leaving a settled group via the dialog.
  - "adding a placeholder toasts": add "Cy" → toast "Cy added".
- [ ] **Step 2: Run** `npx playwright test confirm`. Expected: FAIL (no alertdialog).
- [ ] **Step 3: Implement `ConfirmDialog`** on `src/components/ui/alert-dialog.tsx`, styled like the duplicate warning in `expense-form.tsx` (`rounded-dialog`, `max-w-[22rem]`). Replace each `window.confirm` with it, using this copy:

  | Site | Title | Description | Action | Dismiss |
  |---|---|---|---|---|
  | Delete expense | Delete this expense? | It will be removed from balances. | Delete (destructive) | Cancel |
  | Leave group | Leave {group}? | You can rejoin later with the invite link. | Leave group (destructive) | Cancel |
  | Not received | Mark this payment as not received? | It won't count toward balances. | Not received (destructive) | Cancel |
  | Cancel payment | Cancel this payment? | {recipient} won't be asked to confirm it. | Cancel payment (destructive) | Keep it |
  | Undo payment | Undo this payment? | `undoPrompt` text after its first sentence ("{payer} will owe you {amount} again.") | Undo payment (destructive) | Cancel |
  | New invite link | Make a new invite link? | The old link will stop working. | Make new link | Cancel |
  | Unlink | Unlink {name}? | {name} becomes a placeholder again and can rejoin with the invite link. | Unlink (destructive) | Cancel |
  | Remove | Remove {name} from the group? | Their past entries stay in the group's history. | Remove (destructive) | Cancel |

  `usePaymentAction`'s `prompt` parameter becomes `confirm?: { title; description; actionLabel; dismissLabel? }` and returns props for `ConfirmDialog`; `useConfirmedAction` in settings does the same. Keep `undo-copy.ts` as the source of the undo text.
- [ ] **Step 4: Apply the toast rule.** Success toasts to add: create group "Group created" (`flashToast`, it navigates); add placeholder "{name} added"; claim or join "You joined {group}" (`flashToast`). Move to `toast.error`: `expense-form.tsx` `serverError`, `payment-form.tsx` `serverError`, `join-form.tsx` errors from picking a placeholder (line 108's block), and every caught "Something went wrong. Try again." Leave the single-field forms listed in Global Constraints as they are.
- [ ] **Step 5: Update the E2E specs** that used `page.once('dialog', …)` to `confirmInDialog(page, '<action label>')`; where they asserted the dialog's message, assert the alertdialog's text instead.
- [ ] **Step 6: Run** `npm run lint && npm run typecheck && npm test && npx playwright test`. Expected: all pass. `grep -rn "window.confirm" src` returns nothing.
- [ ] **Step 7: Commit** `feat: in-app confirmation dialogs and a toast for every action`

---

### Task 3: Singil math and message (pure, test-first)

**Files:**
- Create: `src/features/singil/walk.ts`, `walk.test.ts`, `message.ts`, `message.test.ts`
- Modify: `src/lib/money.ts` (+test), `src/lib/dates.ts` (+test)

**Interfaces:**
- Produces:
  ```ts
  // walk.ts
  export type PairEntry =
    | { kind: 'share'; id: string; at: Date; debtor: string; creditor: string; amountCentavos: number;
        expenseId: string; description: string; dueOn: string | null }
    | { kind: 'payment'; id: string; at: Date; from: string; to: string; amountCentavos: number; reversalOf: string | null };
  export type OwedExpense = { expenseId: string; description: string; dueOn: string | null; at: Date };
  /** Entries for one currency, disputed shares and deleted expenses already left out. */
  export function sinceLastEven(entries: PairEntry[], debtor: string, creditor: string):
    { balanceCentavos: number; expenses: OwedExpense[] }  // expenses newest first

  // message.ts
  export function buildSingilMessage(input: {
    debtorName: string; groupName: string; amountCentavos: number;
    expenses: OwedExpense[]; todayIso: string; link: string;
  }): string

  // money.ts
  export function formatMoneyShort(centavos: number, currency?: string): string  // ₱1,250 / ₱1,250.50
  // dates.ts
  export function formatShortDate(iso: string, todayIso: string): string        // "Dec 10", or "Dec 10, 2025" in another year
  ```
- Walk rule: first drop every reversal and the payment it reverses (an undone payment never happened, so the expenses it paid come back). Sort the rest by `at`, then `id`. Running value `r` = what `debtor` owes `creditor`: a share adds `amountCentavos` when `share.debtor === debtor`, subtracts when `share.debtor === creditor`; a payment `debtor→creditor` subtracts, `creditor→debtor` adds. "Last even" is the last index after which `r ≤ 0` (start counts as even). The list is the `share` entries after that index with `share.debtor === debtor`. `balanceCentavos` is the final `r`.
- Message: names = the first two descriptions (newest first); 1 → "for A"; 2 → "for A and B"; n > 2 → "for A, B and {n−2} more"; 0 → no "for" part. Overdue = the earliest `dueOn` among the list that is `< todayIso`; if any, append ` ({description} was due {formatShortDate(dueOn, todayIso)})` after the group name. Shape:
  `Hi Ben! Singil lang 😅 You owe me ₱1,250 for Samgyup, Grab and 2 more in Barkada 2016 (Samgyup was due Dec 10). Details: https://…`

- [ ] **Step 1: Write the failing tests.**
  - `money.test.ts` › `formatMoneyShort(125000)` is `₱1,250`; `125050` → `₱1,250.50`; `1` → `₱0.01`.
  - `dates.test.ts` › `formatShortDate('2026-12-10', '2026-12-18')` is `Dec 10`; `('2025-12-10', '2026-12-18')` is `Dec 10, 2025`.
  - `walk.test.ts` (members `a` debtor, `b` creditor, times t1 < t2 < …):
    - "lists every share when never even": shares 300 (t1), 500 (t2) → balance 800, expenses `[t2, t1]`.
    - "names only expenses after the last even point": share 300 (t1), payment a→b 300 (t2), share 500 (t3) → balance 500, expenses `[t3]`.
    - "a partial payment keeps the expense": share 300 (t1), payment 100 (t2) → balance 200, expenses `[t1]`.
    - "an undone payment brings expenses back": share 300 (t1), payment p1 300 (t2), reversal of p1 (t3) → balance 300, expenses `[t1]`.
    - "debt from the other side resets": share a owes b 300 (t1), share b owes a 300 (t2), share a owes b 100 (t3) → balance 100, expenses `[t3]`.
    - "a balance with no shares names nothing": payment b→a 200 (t1) only → balance 200, expenses `[]`.
    - "even again means nothing owed": share 300, payment 300 → balance 0, expenses `[]`.
  - `message.test.ts`:
    - one expense → `Hi Ben! Singil lang 😅 You owe me ₱300 for Samgyup in Barkada. Details: https://x/g`
    - two → `for Grab and Samgyup`; four → `for Kape, Grab and 2 more`.
    - overdue: Samgyup due `2026-12-10`, today `2026-12-18` → contains `in Barkada (Samgyup was due Dec 10). Details:`; due today → no overdue part.
    - no expenses → `You owe me ₱200 in Barkada. Details: …`
- [ ] **Step 2: Run** `npm test -- src/features/singil src/lib`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the four functions.
- [ ] **Step 4: Run** the same. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Singil message from what's owed since last even`

---

### Task 4: Singil service

**Files:**
- Create: `src/features/singil/service.ts`, `service.test.ts`
- Modify: `src/features/balances/service.ts` (export `pendingCentavos` as `pendingBetween`)

**Interfaces:**
- Consumes: `sinceLastEven`, `buildSingilMessage` (Task 3); `getPayables` (M3: `direction: 'receive'`, `maxCentavos` = balance − pending, only active members, only when > 0); `getAppUrl()`; `GroupView.inviteToken`.
- Produces:
  ```ts
  export type Singil = { groupId: string; groupName: string; memberId: string; name: string; text: string };
  /** One per member who owes the viewer in this group, after their pending payments. Keyed by memberId. */
  export async function getGroupSingils(db: Db, input: { actorUserId: string; groupId: string }): Promise<Map<string, Singil>>
  /** Per friend userId, one Singil per group where that friend owes the viewer. */
  export async function getHomeSingils(db: Db, userId: string): Promise<Map<string, Singil[]>>
  ```
- Message amount is `maxCentavos` from `getPayables` (balance − pending), PHP only. Entries load: splits on non-deleted expenses in the group where the payer is one of the pair and the split member is the other, `disputed_at is null`, `at = expenses.createdAt`; confirmed payments between the pair, `at = resolvedAt ?? createdAt`, `reversalOf = reversalOfPaymentId`. Link: the member has a `user_id` → `${getAppUrl()}/groups/${groupId}`, placeholder → `${getAppUrl()}/join/${inviteToken}`. `todayIso = todayInManila()`.

- [ ] **Step 1: Write the failing tests** (PGlite, like `balances/service.test.ts`; Ana with placeholder Ben and Cy):
  - "builds a message for each person who owes you": Ana pays Samgyup 300 equal with Ben → `getGroupSingils(...).get(benM)!.text` starts `Hi Ben! Singil lang 😅 You owe me ₱150 for Samgyup in Barkada.` and ends `/join/<token>` (Ben is a placeholder).
  - "no Singil for what you owe or for settled people": Cy has no entry.
  - "pending payments lower the amount and can hide it": Ben (claimed, signed in) logs a pending 100 → amount `₱50`; logs pending 150 → no entry.
  - "a disputed share is left out": Ben disputes his share on a second expense → the message names only the first.
  - "members with an account get the group link": claimed Ben → ends `/groups/<groupId>`.
  - "home lists one per group": Ben owes Ana in two groups → `getHomeSingils(db, ana.id).get(benUserId)` has 2 entries with both group names.
- [ ] **Step 2: Run** `npm test -- src/features/singil/service`. Expected: FAIL.
- [ ] **Step 3: Implement** the service.
- [ ] **Step 4: Run** it. Expected: PASS.
- [ ] **Step 5: Commit** `feat: load Singil messages for the group page and home`

---

### Task 5: Singil button

**Files:**
- Create: `src/components/singil-button.tsx`, `tests/e2e/singil.spec.ts`
- Modify: `src/app/(app)/groups/[groupId]/page.tsx`, `balances-card.tsx`, `src/app/(app)/page.tsx`

**Interfaces:**
- Consumes: `getGroupSingils`, `getHomeSingils` (Task 4).
- Produces: `SingilButton({ singils }: { singils: Singil[] })` (client). One singil → tapping shares; several → a `DropdownMenu` titled "Remind {name} about" listing group names, each shares its message. Sharing: `navigator.share({ text })` when `navigator.share` exists; an `AbortError` is ignored; any other failure, or no share API, falls back to `navigator.clipboard.writeText(text)` and `toast('Reminder copied. Paste it in Messenger.')`. Accessible name `Singil: send reminder to {name}`. Works offline (`offlineOk` once Task 8 adds it).

- [ ] **Step 1: Write the failing E2E** `singil.spec.ts` (Chromium has no `navigator.share` on desktop, so the clipboard path runs; grant `clipboard-read`, `clipboard-write`):
  - "Ana reminds Ben from the group page": `setupPair` (Ana paid 300 equal) → on Ana's group page click `Singil: send reminder to Ben` → toast "Reminder copied. Paste it in Messenger." → clipboard text matches `/^Hi Ben! Singil lang 😅 You owe me ₱150 for Samgyup in .+\. Details: http:\/\/localhost:3100\/groups\/[0-9a-f-]+$/`.
  - "Ben sees no Singil for what he owes": Ben's group page has no `Singil` button.
  - "home friend row reminds per group": Ana's home → Ben's friend row → Singil → clipboard has the same message.
- [ ] **Step 2: Run** `npx playwright test singil`. Expected: FAIL.
- [ ] **Step 3: Implement** and place: on the group page, `BalancesCard` gets `singils: Map<string, Singil>` and renders `SingilButton` on `owed` lines whose member has an entry, before the "Record payment" link; on home, friend rows get a trailing `SingilButton` when `getHomeSingils` has entries for that friend. Layout per the Task 1 frames.
- [ ] **Step 4: Run** `npx playwright test singil a11y`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Singil button on balances and friend totals`

---

### Task 6: Install: manifest, icons, install card

**Files:**
- Create: `src/app/manifest.ts`, `scripts/render-icons.mjs`, `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `src/app/(app)/install-card.tsx`, `tests/e2e/install.spec.ts`
- Modify: `src/app/(app)/page.tsx`

**Interfaces:**
- `manifest()` returns `{ name: 'May Utang Ako?', short_name: 'May Utang Ako?', description: 'Do I owe you? Track utang with your friends.', start_url: '/', scope: '/', display: 'standalone', background_color: '#F6F7F9', theme_color: '#F6F7F9', icons: [192 any, 512 any, 512 maskable] }` with `src` under `/icons/`.
- `InstallCard()` (client): hidden when `matchMedia('(display-mode: standalone)').matches` or `navigator.standalone`, or `localStorage['install-card-dismissed'] === '1'`. iPhone/iPad Safari (UA has `iPhone|iPad` and no `CriOS|FxiOS`) → text "Add May Utang Ako? to your Home Screen. Tap Share, then Add to Home Screen."; when a `beforeinstallprompt` event was captured → text "Install May Utang Ako? on this phone." with an "Install app" button calling `prompt()`; otherwise renders nothing. "Not now" sets the dismissed key.

- [ ] **Step 1: Write the failing E2E** `install.spec.ts`:
  - "manifest is valid": `GET /manifest.webmanifest` → JSON with `short_name` "May Utang Ako?", `display` "standalone", three icons; each icon URL returns 200 `image/png`.
  - "install card on iPhone, dismissed for good": new context with an iPhone Safari user agent, signed in → home shows "Tap Share, then Add to Home Screen."; "Not now" hides it; reload → still hidden.
- [ ] **Step 2: Run** `npx playwright test install`. Expected: FAIL.
- [ ] **Step 3: Render the icons** with `scripts/render-icons.mjs` (Playwright Chromium screenshots `docs/design/brand/icon.svg` at 192 and 512 px; the maskable icon draws the same art at 72% size centered on `#F5B700`, so the page stays inside the 80% safe circle). Commit the PNGs; the script is run by hand.
- [ ] **Step 4: Implement** `manifest.ts` and `InstallCard` (on home, above the groups panel).
- [ ] **Step 5: Run** `npx playwright test install a11y`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: installable app with icons and an install card`

---

### Task 7: Service worker and saved pages

**Files:**
- Create: `public/sw.js`, `src/lib/offline/sw-bridge.tsx`, `src/lib/offline/clear.ts`, `src/app/offline/page.tsx`, `tests/e2e/offline.spec.ts`
- Modify: `next.config.ts` (headers for `/sw.js`), `src/proxy.ts` (matcher excludes `offline`), `src/app/(app)/layout.tsx` (mount `SwBridge`), `src/app/(app)/account-menu.tsx` (clear before sign-out), `src/app/sign-in/sign-in-form.tsx` and `src/app/verify/page.tsx` (clear after sign-in), `playwright.config.ts` if needed for an offline project

**Interfaces:**
- Caches: `pages-v1` (saved HTML), `static-v1` (`/_next/static/*`, fonts), `shell-v1` (`/offline`). Each stored response gets header `x-saved-at` (ISO).
- `sw.js` behavior:
  - `install`: cache `/offline` into `shell-v1`; `skipWaiting()`. `activate`: `clients.claim()`; delete caches whose names aren't the three above; expire entries older than 30 days.
  - `fetch`, GET navigations not excluded by Global Constraints: network first; a 200 `text/html` response (not a redirect) is stored in `pages-v1` with `x-saved-at`, then the oldest beyond 50 are deleted. Network failure → saved copy with `data-saved-at="<ISO>"` inserted into the `<html` tag (the root `<html>` has `suppressHydrationWarning`), else `/offline` from `shell-v1`.
  - `fetch`, `/_next/static/*` and font files: cache first; on a hit older than 1 day, re-store with a new `x-saved-at` so files in use don't expire.
  - `message` `{ type: 'save-page', url }`: skip if a copy younger than 5 minutes exists; else fetch it and store as above.
  - `message` `{ type: 'clear' }`: delete `pages-v1` and `static-v1`, reply on the message port when done.
- `SwBridge()` (client, in the app layout): registers `/sw.js` when `NODE_ENV === 'production'`; on each `usePathname()` + search change while `navigator.onLine`, posts `save-page` for `location.href`; while offline, intercepts clicks on same-origin `<a>` elements and does `window.location.assign(href)` so the service worker can answer.
- `clearSavedPages(): Promise<void>` posts `clear` to the active worker and waits (max 2 s), then also calls `caches.delete` for `pages-v1` and `static-v1` directly as a fallback.
- `/offline` page: static, no data; `EmptyState` with icon `wifi-off`, bold "This page isn't saved yet", text "Open it once while online and it will be here next time.", link "Go to your groups" to `/`.

- [ ] **Step 1: Write the failing E2E** `offline.spec.ts`. These run against a production build (`npm run build` then `npm run start`, as CI does); `test.skip(!process.env.CI, 'needs the production service worker')`, with a note that local runs use `npm run build && CI=1 npx playwright test offline`.
  - "a visited group opens offline": sign in, open home, open the group by clicking its row (in-app navigation), wait for `navigator.serviceWorker.ready` and for `caches.match(groupUrl)` to resolve truthy, `context.setOffline(true)`, `page.goto(groupUrl)` → group name and balance visible.
  - "a never-visited page shows the offline page": offline `goto('/groups/<random uuid>')` → "This page isn't saved yet".
  - "sign-out clears saved pages": visit the group, sign out, go offline, `goto(groupUrl)` → offline page.
  - "receipts are never saved": after viewing a payment with a receipt, `caches.match(receiptUrl)` is undefined.
  - "saved page survives a new service worker": after saving the group page, unregister the worker and register `/sw.js` again (this runs `install` and `activate`, as a deploy does) → `caches.keys()` still includes `pages-v1` and `static-v1`; go offline, open the group → it renders with styles (`getComputedStyle(document.body).backgroundColor` is `rgb(246, 247, 249)`).
- [ ] **Step 2: Run** `npm run build && CI=1 npx playwright test offline`. Expected: FAIL.
- [ ] **Step 3: Implement** `sw.js`, headers, proxy matcher, `/offline`, `SwBridge`, `clearSavedPages`, and the sign-in/out calls.
- [ ] **Step 4: Run** the same. Expected: PASS. Then `npx playwright test` (dev) still passes, with the offline spec skipped.
- [ ] **Step 5: Commit** `feat: service worker keeps visited pages for offline viewing`

---

### Task 8: Offline banner and turned-off controls

**Files:**
- Create: `src/lib/offline/offline-context.tsx`, `src/components/offline-banner.tsx`
- Modify: `src/app/layout.tsx` (provider), `src/app/(app)/layout.tsx` (banner above the header), `src/components/ui/button.tsx`, Buttons that don't call the server: `invite-card.tsx` (share, copy), `singil-button.tsx`, `src/app/error.tsx` (Try again), `ConfirmDialog`'s dismiss button; `tests/e2e/offline.spec.ts`

**Interfaces:**
- `OfflineProvider` computes `offline = !navigator.onLine || savedAt !== null` from the `online`/`offline` events and `document.documentElement.dataset.savedAt`; when `online` fires on a saved copy, it calls `location.reload()`.
- `useIsOffline(): boolean` (false on the server and before hydration); `useSavedAt(): Date | null`.
- `Button` gains `offlineOk?: boolean`; it is disabled when `useIsOffline() && !offlineOk`, on top of its own `disabled`. `button.tsx` becomes a client module.
- `OfflineBanner()`: renders nothing online; otherwise a `role="status"` bar, ink background with paper text, "You're offline. Changes need a connection." plus " Saved {formatRelative(savedAt, now)}." on a saved copy.

- [ ] **Step 1: Add failing E2E cases** to `offline.spec.ts`:
  - "the banner says how old the page is": offline saved group page → status text matches `/You're offline\. Changes need a connection\. Saved (just now|\d+ minutes? ago)\./`.
  - "buttons that change things are off": on the offline group page, the add-someone form's "Add" button and "Leave group" are disabled; "Copy link" and Singil are enabled.
  - "coming back online reloads": `setOffline(false)` → banner disappears.
- [ ] **Step 2: Run** `npm run build && CI=1 npx playwright test offline`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement** the provider, banner, `Button` change and `offlineOk` marks.
- [ ] **Step 4: Run** it, then `npx playwright test a11y`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: offline banner with the saved time; controls wait for a connection`

---

### Task 9: Keep what people type into sign-in before the page is ready

**Files:**
- Modify: `src/app/sign-in/sign-in-form.tsx`, `tests/e2e/sign-in.spec.ts`, `tests/e2e/helpers/auth.ts` (drop the "typing earlier would be reset" wait once fixed)

- [ ] **Step 1: Write the failing E2E** "typing before the page is ready is kept": `page.route('**/_next/static/chunks/**', r => setTimeout(() => r.continue(), 3000))`, `goto('/sign-in')`, fill Email with `ana@example.com` as soon as the input is attached (it must not be `disabled` before hydration), then wait for "Send code" to be enabled → the field still reads `ana@example.com`; clicking Send code reaches the code step.
- [ ] **Step 2: Run** `npx playwright test sign-in`. Expected: FAIL (field disabled or reset).
- [ ] **Step 3: Implement.** Inputs are not disabled before hydration (only the submit button waits); on mount, read the DOM value of the email and code inputs through refs and copy any non-empty value into state.
- [ ] **Step 4: Run** `npx playwright test sign-in`. Expected: PASS.
- [ ] **Step 5: Commit** `fix: sign-in keeps what was typed before the page finished loading`

---

### Task 10: Date fields that read like the app

**Files:**
- Create: `src/components/date-field.tsx`
- Modify: `src/app/(app)/groups/[groupId]/expenses/expense-form.tsx` (both date inputs), `docs/design.md` (new `DateField` row), `docs/design/mockup.html` (due date set, with the clear button), `tests/e2e/expenses.spec.ts`

**Interfaces:**
- Consumes: `formatShortDate(iso, todayIso)` (Task 3), `todayInManila()`.
- Produces:
  ```ts
  export function DateField(props: {
    id: string;
    value: string;                 // ISO yyyy-mm-dd, or '' for none
    onChange: (iso: string) => void;
    onBlur?: () => void;
    clearable?: boolean;           // shows the clear button when value is set
    clearLabel?: string;           // e.g. 'Clear due date'
    invalid?: boolean;
  }): React.ReactElement
  ```
  Used through React Hook Form's `Controller` for `occurredOn` and `dueOn` (`dueOn` empty string maps to `null` as today).
- Layout: a `relative` wrapper styled like `Input` (`h-12`, `rounded-control`, border `line`, `bg-card`), leading `Calendar` icon (`muted`, 1.75 stroke), the text (`formatShortDate` or muted "None"), the native `<input type="date">` `absolute inset-0 opacity-0` on top with the `id`, and the clear button above the input (`relative z-10`). Focus ring and error border come from `:focus-within` and `invalid` on the wrapper. On click, call `input.showPicker?.()` inside a `try` (some browsers throw when it isn't allowed).

- [ ] **Step 1: Write the failing E2E** in `expenses.spec.ts`:
  - "date fields show the app's format": on the add-expense form, the Date field's visible text is today's date as `formatShortDate` would give it (e.g. "Dec 18"), and the due date shows "None".
  - "picking and clearing a due date": `page.getByLabel('Due date (optional)').fill('2026-12-25')` → the field shows "Dec 25"; click "Clear due date" → shows "None", and saving the expense stores no due date (the expense page shows no due line).
  - The existing expense specs that fill dates keep passing unchanged (they fill the labelled input).
- [ ] **Step 2: Run** `npx playwright test expenses`. Expected: the new cases FAIL.
- [ ] **Step 3: Implement** `DateField` and use it in the expense form; update `docs/design.md` and the mockup.
- [ ] **Step 4: Run** `npx playwright test expenses a11y`. Expected: PASS, no axe violations in either theme.
- [ ] **Step 5: Commit** `feat: date fields that read like the app and open the phone's picker`

---

### Task 11: Branch check

- [ ] **Step 1: Run** `npm run lint && npm run typecheck && npm test && npx playwright test && npm run build && CI=1 npx playwright test offline install`. Expected: all pass.
- [ ] **Step 2: Lighthouse** `npm run lhci`. Expected: thresholds still met (performance 90, accessibility 100, best practices 95).
- [ ] **Step 3:** Push the branch and open the PR against `master` with the QA rows from Task 1 listed as "to check on the preview".
