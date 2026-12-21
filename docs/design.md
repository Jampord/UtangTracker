# May Utang Ako? — Design system

The visual and writing system for the app. Spec §12 sets the brief: usability first, in the style of clean fintech apps, with barkada personality in the accents (warm colors, friendly empty states, light humor in non-critical places), and money figures that stay crisp and serious.

The mockups are in `docs/design/mockup.html`: every M1 to M4 screen with its states, in light and dark (toggle at the top of the page). Open it in a browser. When this document and the mockup disagree, this document wins; fix the mockup.

## Where it comes from

The oldest utang tracker in the Philippines is the *listahan*: the notebook at the sari-sari store where the tindera writes who owes what in ballpoint, debts in red ink. The app borrows three things from it and nothing else:

- **Ballpoint ink** for text: a deep blue-black, not pure black.
- **Red ink for what you owe, green for what you're owed.** The direction is always spelled out in words too ("You owe Cy", "Ben owes you"), so color is never the only signal.
- **Handwriting in exactly two places:** the wordmark (Kalam, turned into shapes and hand-tuned) and the settled-up state ("Walang utang! 🎉"). Everywhere else the type is a clean grotesk, because money has to read as exact.
- **One drawing, on the sign-in screen:** the "who, me?" meme, answering the app's name. Brows shot up, wide eyes looking straight at you, a mouth wide open mid-gasp, head tilted, a chunky cartoon hand with one fat finger pressing his own chest under the collar, and a handwritten "?". Ink lines with a slight pen wobble, a mango shirt. It is the only illustration in the app.

The warm accent is **mango yellow**, the color of the primary action on every screen.

## Color

Two themes. The app follows the phone's setting; the account menu offers `System`, `Light` and `Dark`, saved per device (`next-themes`, `attribute="class"`, default `system`). No flash of the wrong theme on load.

| Token | Light | Dark | Use |
|---|---|---|---|
| `ink` (foreground) | `#1C2230` | `#EEF0F4` | Text, icons |
| `paper` (background) | `#F6F7F9` | `#141A24` | App background |
| `surface` (card, popover, input) | `#FFFFFF` | `#1D2431` | Panels, inputs, sheets, dialogs |
| `mango` (primary) | `#F5B700` | `#F5B700` | Primary buttons, selected segment, focus halo |
| `on-mango` (primary-foreground) | `#1C2230` | `#1C2230` | Text on mango, both themes |
| `owed` | `#1E7B4F` | `#4CC08A` | Amounts others owe you |
| `owe` (also destructive) | `#C0262D` | `#F2777C` | Amounts you owe; destructive actions |
| `muted` (muted-foreground) | `#5D6677` | `#A3ACBB` | Secondary text |
| `line` (border, input) | `#E3E6EB` | `#2C3442` | Dividers, input borders |
| `ring` | `#1C2230` | `#EEF0F4` | Focus ring |

Contrast, computed: light: ink on paper 14.8:1, muted on paper 5.4:1, owed 5.2:1, owe 5.9:1 on surface; dark: ink on paper 15.3:1, muted 6.8:1, owed 6.8:1, owe 5.7:1 on surface; on-mango 8.8:1. All meet WCAG AA for body text.

Mango on paper is only 1.7:1 in light mode, so mango is a fill behind `on-mango` text and a decorative halo. It is never text, an icon color, or the only outline of a control.

## Type

- **Hanken Grotesk** (variable, `next/font/google`, `--font-sans`) for all UI text and numbers. Amounts always use `font-variant-numeric: tabular-nums`.
- **Kalam** 700 (`next/font/google`, `--font-hand`) only for "Walang utang! 🎉" and the "?" in `WhoMe`. The wordmark ships as shapes, so it needs no font.

| Role | Size / line height | Weight |
|---|---|---|
| Caption | 13 / 18 | 400–500 |
| Body | 15 / 22 | 400 |
| Row title | 15 / 22 | 600 |
| Section title | 17 / 24 | 600 |
| Page title | 22 / 28 | 650 |
| Row amount | 17 / 22 | 600 |
| Hero amount | 40 / 44 | 700 |

Minimum text size 13 px. No weights below 400. Sentence case everywhere. No all-caps labels, no labels above headings, no arrows appended to links, no `·` or `—` separators in meta lines (the date goes in the row's date tile, so the meta line is just "Ana paid ₱3,200.00").

## Money and dates

- In the app, amounts always show 2 decimals: `₱3,200.00`, `₱0.01`. Use the `Amount` component; never format money by hand.
- The currency sign is set at 0.7 em, weight 500, before the figures. Negative amounts never appear; direction is carried by words and color.
- The Messenger reminder text (M4) drops `.00`: "You owe me ₱1,250 for…".
- Amount fields accept what the person types ("1250", "1,250.5", "₱ 1250") and reformat when they leave the field ("1,250.00"). Text that can't be read stays as typed, with the error under the field.
- Dates: `Dec 16, 2026`; `Dec 16` when it's this year. Relative times in the feed: "just now", "5 minutes ago", "2 hours ago", then the date.

## Shape, space and elevation

- Single column, `max-width: 30rem` (480 px), centered, 16 px side padding on phones and 24 px from 640 px up. 24 px between sections, 12 px inside them.
- Radius follows hierarchy: panels 20 px, dialogs and sheets 24 px, inputs and secondary buttons 12 px, the primary button 14 px, avatars and chips fully round.
- Panels are flat (surface on paper). Shadows only where something floats: the action bar, dialogs, menus and toasts.
- Lists are rows inside one panel with line dividers, not stacks of separate cards. Rows are at least 56 px tall; every tap target is at least 44 px.
- Rows lead with something that identifies them: a person's avatar, a group tile, an expense's date tile or an activity icon. Rows that open another screen end with a muted chevron.

## Layout and navigation

Every screen has one primary action, in a **sticky action bar at the bottom**, in thumb reach, above the iPhone home indicator (`padding-bottom: max(12px, env(safe-area-inset-bottom))`, `viewport-fit=cover`). Toasts appear above that bar.

Navigation is a stack: the header carries the wordmark and the account button; inner screens add a back link (`‹ Groups`, `‹ Barkada 2016`). Notifications get a bell in the header in M4 (branch B); there is no bottom tab bar, because the sticky action bar already holds the bottom of the screen. On larger screens the column stays centered with more padding; nothing else changes.

```
Group page
┌──────────────────────────────┐
│ ◉ May Utang Ako?         (A) │  logo, account menu
│ ‹ Groups                     │
│ Barkada 2016          ⚙      │  page title, settings (admins)
│ 5 members                    │
│ ┌──────────────────────────┐ │
│ │ Ben owes you             │ │  balance panel: the largest
│ │ ₱1,250.50                │ │  viewer balance is the hero,
│ │ You owe Cy      ₱300.00  │ │  the rest are rows
│ │ Everyone's balances    3 │ │  expands in place
│ └──────────────────────────┘ │
│ Expenses          See all    │
│ ┌──────────────────────────┐ │
│ │ Samgyup        You lent  │ │
│ │ Ana paid ₱3,200.00       │ │
│ │ Dec 16        ₱2,560.00  │ │
│ └──────────────────────────┘ │
│ Members, invite link, ...    │
├──────────────────────────────┤
│ [       Add expense        ] │  sticky, mango
└──────────────────────────────┘
```

## Components

| Component | What it is |
|---|---|
| `Logo` | `header`: the mark (32 px) and the wordmark (32 px tall), 8 px apart. `hero`: the wordmark alone, 66 px tall, on one line down to 360 px wide screens. The wordmark is inline SVG shapes from `docs/design/brand/wordmark.svg` with the letters in `currentColor` and the underline in `--owe` (so it turns pink in dark), `role="img"`, label "May Utang Ako?" |
| `AccountMenu` | Round button with the user's initial (accessible name `Account`), opening a menu: name, email, theme choice (`System` / `Light` / `Dark`), `Sign out` |
| `BackLink` | Chevron + parent name, 44 px tall |
| `Amount` | `centavos`, `currency`, `tone` (`owe` / `owed` / `neutral`), `size` (`hero` / `row` / `inline`) |
| `Panel` / `Row` | Surface panel with optional title and action; rows with title, subtitle and trailing content, linkable |
| `ActionBar` | Sticky bottom bar holding the screen's primary button |
| `Segmented` | Three-way choice for split mode (`Split equally` / `Exact` / `One owes`, each with an icon: divide, list, user; short so they fit at 360 px); selected segment uses mango |
| `Avatar` | Initial in a tinted circle, 36 px in lists and 28 px inline. The tint comes from the member id (hash mod 6) and never changes. Six tints, none red or green so they never read as owe / owed: light `#DCE7FB/#1F4E9E`, `#E6E0FA/#5137A6`, `#FCE3CF/#8F4410`, `#D3EEF0/#155F66`, `#F7DDEB/#8E2A62`, `#E3E7EE/#3A4558`; dark `#23365A/#B9CEF5`, `#34295A/#CFC3F5`, `#4A3020/#F5C9A6`, `#1C3E42/#A6DCE1`, `#46243A/#F2B8D6`, `#2A3240/#C5CDDA` (background/text, all above 6:1). The viewer's own avatar in the header is ink on paper. |
| `GroupTile` | The group's initial in a 42 px rounded square (13 px radius) with the same tints, keyed by group id |
| `DateTile` | 44 px rounded square in `paper`: month (13 px, muted) over day (17 px, 650). Leads every expense row |
| `EventIcon` | 32 px `paper` circle with a 16 px muted lucide icon, leading each activity row: `plus` added, `pencil` edited, `trash` deleted, `user-plus` someone added, `link` joined or claimed, `users` group created, `log-out` left or removed, `banknote` payment recorded, `circle-check` confirmed, `circle-x` not received or cancelled, `undo-2` undone, `flag` disputed, `flag-off` dispute withdrawn or cleared, `shield` admin assigned |
| `AmountField` | Input with `₱` inside, `inputMode="decimal"`, reformat on blur |
| `DateField` | Input-styled field with a leading `calendar` icon (muted) and the date as "Dec 16" ("Dec 16, 2025" in another year); empty reads "None" in muted text. The browser's `<input type="date">` lies over it at `opacity: 0`, so a tap opens the phone's own picker (and `showPicker()` on a computer). Focus ring and error border follow the inner input. Optional clear button (`x`, 44 px target, e.g. "Clear due date") shown when a date is set; it works offline |
| `EmptyState` | Lucide icon (24 px, muted) in a 52 px `paper` circle, an optional bold line, one line of text, the action that fixes it |
| `SettledState` | "Walang utang! 🎉" in Kalam over "You're all settled up" |
| `ErrorState` | Icon, what happened, what to do, a `Try again` or back action |
| `OfflineBanner` | Thin bar at the very top of the screen, above the header, ink with paper text (it inverts in dark): "You're offline. Changes need a connection." On a saved copy it adds when the copy was saved: "Saved 2 hours ago." |
| `InstallCard` | Panel at the top of home with the app icon, "Add May Utang Ako? to your home screen" and a close button named "Not now". On iPhone the text is "Tap Share, then Add to Home Screen." (iPhone has no install button). On Android it shows an "Install app" button that opens the browser's prompt |
| `SingilButton` | Secondary button, 48 px tall: "Singil" over "Send reminder" in 13 px muted, so the Taglish word always has its English line. On a group balance row it sits next to "Record payment". On home Friends, with one shared group it copies the reminder; with several it opens a menu titled "Remind {name} about" with one row per group |
| `PageSkeleton` | Skeletons shaped like the real content: title, balance panel, three rows |
| `Toast` | Sonner, bottom-center above the action bar, ink background in light, surface in dark |
| `ConfirmDialog` | Every confirmation. Title is the question, text is the cost, a dismiss button (focus starts here) and an action button named for what happens, red when destructive. Stays open and busy while the action runs; closes on success |

Icons are lucide at 1.75 stroke (2.25 inside the primary button), in `ink` or `muted`. Where they go: leading icons on actions that add (`plus`), edit (`pencil`), delete (`trash`), leave (`log-out`), share and copy, and refresh (`Send a new code`, `Make a new invite link`, `Try again`); leading icons in inputs that need a hint (`mail`, `user`, `calendar`, `user-plus`); a `circle-alert` before every error message and an `info` before notes; a `circle-check` in success toasts. Primary buttons that move forward (`Send code`, `Sign in`, `Continue`, `Save`, `Join`) have no icon. The only custom illustration is `WhoMe` on sign-in: an inline SVG (no image request), 206×209, `aria-hidden` because the wordmark next to it carries the meaning. Strokes and the "?" use `ink`, the face and hands `surface`, the eye whites `paper`, the shirt mango, and the hair stays dark in both themes (`#1C2230` in light, `#0C1018` with the light outline in dark). The pen wobble is an `feTurbulence` + `feDisplacementMap` filter (scale 2.4); give its id a `useId()` so two copies never clash. The filter is static, so reduced motion doesn't affect it. Its source is in the sign-in frame of the mockup.

## Brand assets

The logo is the **listahan**: the sari-sari store notebook where your utang gets written down. Source files are in `docs/design/brand/`.
- **App icon:** a notebook page on mango, turned 4° left: ruled blue lines, a red margin, his face at the top (a bold, simple version of the `WhoMe` face: thick strokes, solid hair, brows up, gasp; no wobble, no hand) and "₱ 500" in red ink on the lines. Kalam has no peso sign, so the ₱ is Kalam's "P" with two pen bars. Rounded by the platform (`brand/icon.svg`). Used at 64 px and up: `apple-icon.png` (180), the preview cards, and in M4 the PWA set (192, 512, maskable, keeping the page inside the safe zone).
- **Mark:** his face alone on a mango rounded square (`brand/mark.svg`), for the header, where the page is too busy at 32 px.
- **Wordmark:** "May Utang Ako?" in Kalam 700, turned into shapes with tighter spacing, a slight baseline bounce and a bigger "?" tilted 8°, with a ballpoint double underline in debt red. `wordmark.svg` (ink, #C0262D underline) and `wordmark-dark.svg` (#EEF0F4, #F2777C underline); `lockup.svg` is the mark and wordmark together. Never retype it in a font.
- **Tiny mark:** at 32 and 16 px the face can't survive, so tabs and `favicon.ico` use a mango rounded square with two brows, two eyes and a gasp (`brand/favicon.svg`). It is also `icon.svg`.
- **Default preview card** (`opengraph-image`, 1200×630): paper background, the app icon at the left, the wordmark shapes beside it (underline always #C0262D, since the card is light), "Do I owe you?" under it.
- **Invite preview card** (`/join/[token]`): title "Join Barkada 2016 on May Utang Ako?", description "5 members already track who owes what here.", image with the app icon, the group name and member count, and "Join on" with a small wordmark. An invalid or old token gets the default card and the generic title, never an error. No member names appear in the card.

## Motion

Calm by default. No entrance animations and no animated numbers. Motion only answers an action: dialogs and menus fade and scale in (150 ms ease-out), the everyone list expands (200 ms), buttons darken on press. `prefers-reduced-motion: reduce` removes all of it.

## Writing

Words are interface. Plain English, sentence case, active voice.

- **Buttons say what happens**, and the toast repeats the verb: `Add expense` → "Expense added"; `Save` (on edit) → "Expense updated"; `Delete` → "Expense deleted"; `Make a new invite link` → "New invite link ready".
- **Errors say what happened and how to fix it.** No apologies, no "Oops", no blame. "The amounts add up to ₱900.00, but the total is ₱1,000.00." When the cause is unknown: "Something went wrong. Try again."
- **Empty states point at the next action.** "No expenses yet. Add the first one."
- **Confirmations name the cost.** "Delete this expense? It will be removed from balances."
- **People are named, not "user" or "member".** "Ben owes you", "Ana paid".
- **Payment words follow the money.** Toasts: "Payment recorded", "Bayad na! ✅" over "Payment confirmed", "Marked as not received", "Payment cancelled", "Payment undone", "Share disputed", "Dispute withdrawn". Confirmations: "Mark this payment as not received? It won't count toward balances.", "Undo this payment? {payer} will owe you {amount} again.", "Cancel this payment?". Payment states read "Waiting for {name} to confirm", "Waiting for you", "Confirmed", "Not received", "Cancelled", "Undone"; payments that don't count are muted and struck through.
- **Toasts carry the response.** Every successful action toasts the verb; failures toast the server's message; "Something went wrong. Try again." is always a toast. Errors about one field stay under it (`FieldError`). Single-field forms (new group, rename, add placeholder, onboarding name, dispute reason, join's new name, sign-in) keep their server errors under that field.
- **Dialogs follow one copy table.** Title is the question, the text is the cost, the action repeats the verb, the dismiss button says `Cancel` unless it is more exact.

  | Site | Title | Text | Action | Dismiss |
  |---|---|---|---|---|
  | Delete expense | Delete this expense? | It will be removed from balances. | Delete (red) | Cancel |
  | Leave group | Leave {group}? | You can rejoin later with the invite link. | Leave group (red) | Cancel |
  | Not received | Mark this payment as not received? | It won't count toward balances. | Not received (red) | Cancel |
  | Cancel payment | Cancel this payment? | {recipient} won't be asked to confirm it. | Cancel payment (red) | Keep it |
  | Undo payment | Undo this payment? | {payer} will owe you {amount} again. | Undo payment (red) | Cancel |
  | New invite link | Make a new invite link? | The old link will stop working. | Make new link | Cancel |
  | Unlink | Unlink {name}? | {name} becomes a placeholder again and can rejoin with the invite link. | Unlink (red) | Cancel |
  | Remove | Remove {name} from the group? | Their past entries stay in the group's history. | Remove (red) | Cancel |
- **Singil copy is fixed.** The message starts "Hi {name}! Singil lang 😅 You owe me {amount}", amounts drop `.00` (₱1,250, ₱1,250.50), and the toast reads "Reminder copied. Paste it in Messenger."
- **Taglish only where spec §11 allows it**, always with the English line: the app name, Singil, "Bayad na! ✅", "Walang utang! 🎉".
- Numbers and dates follow "Money and dates" above.

## Quality floor

- WCAG 2.2 AA in both themes. Visible focus ring (2 px `ring` with the mango halo) on every interactive element.
- Automated: axe checks in the browser tests (no serious or critical violations); Lighthouse CI on the phone profile for `/sign-in` and an invite page, failing below performance 90, accessibility 100, best practices 95.
- Manual, once per milestone: `docs/qa-checklist.md` (VoiceOver on iPhone and TalkBack on Android through sign-in, join and add expense, plus the real-phone checks).
- Screenshot comparison tests start in M4, once the screens settle.
