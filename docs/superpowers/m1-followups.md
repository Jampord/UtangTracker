# Milestone 1 follow-ups

Review findings left open when M1 was finished, for planning M2. Nothing here
blocks M1: each one was triaged as safe to defer in the final whole-branch
review.

## Do early in M2

- **Double tap on "Create group" can create two groups.** `new-group-form.tsx`
  clears `submitting` in `finally`, which re-enables the button while
  `window.location.assign` is still navigating. Clear it only on the error paths.
- **Signed-out deep links into the app lose their destination, and app pages
  show a blank shell while the session loads.** `(app)/layout.tsx` calls
  `requireUser()` without `next` inside a Suspense with no fallback. Add a
  `proxy.ts` that checks the Better Auth session cookie and redirects with a 307
  to `/sign-in?next=<path>`, and give the Suspense a skeleton fallback. This also
  silences the dev-only "Could not validate `instant` … NEXT_REDIRECT" log.
- **Home member counts scan every group.** `listGroupsForUser` counts members
  for all groups (`src/features/groups/service.ts`). Filter with
  `inArray(groupMembers.groupId, ids)` and add an index that starts with
  `group_members.user_id`.
- **Tests to add:** cross-group placeholder claim; non-admin settings 404 (E2E);
  non-member regenerate/unlink return NOT_FOUND; rejoin after leaving (lands
  with M2's leave feature, together with a test that sets the user's own
  `leftAt`).

- **Production-level UI.** M1 screens use the default shadcn neutral theme and Geist (and the body font variable points at itself). Restyle everything to `docs/design.md`: M2 plan, Task 3.

## Can wait

- `getAppUrl()` returns `undefined` on a preview with no `VERCEL_URL`
  (Vercel always sets it).
- On a preview, opening the per-deployment URL instead of the branch URL fails
  Better Auth's origin check.
- `AUTH_RATE_LIMIT=off` is refused only when `VERCEL_ENV=production`; on any
  other production host, never set it.
- Sign-in email says "10 minutes" as text, separate from `expiresIn: 600`.
- `/join/%00` (NUL byte in the token) probably returns a 500.
- The join page builds `next` without `encodeURIComponent`; the actions encode it.
- No pending indicator on placeholder buttons on the join page.
- Rename field keeps the raw typed value instead of the cleaned-up name.
- `'Invalid input'` vs `BAD_INPUT` thrown inconsistently in actions (logged as
  unexpected errors).
- Share button's `catch` swallows real `navigator.share` errors, not just cancel.
- "Add someone" appears only as placeholder text, with no visible title.
- Typing into sign-in fields before hydration gets reset on slow phones (M4).
- `SignOutButton` ignores errors.
- Concurrent double "Make a new invite link" shows the generic error.
- Test hygiene: Resend sender paths untested, temp dirs not cleaned, loose
  `toThrow` matchers, race tests without spy call counts, `action.test` redirect
  assertion too loose, "open again" E2E doesn't check URL or member count.
- Token helper lives in `invites/service`; move to `invites/token.ts`.
- Styling is the plain neutral palette; spec §12 asks for a warm accent.
