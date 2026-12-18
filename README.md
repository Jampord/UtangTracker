# May Utang Ako?

A small web app for keeping track of who owes you money and who you owe. You record a debt, record payments between two people, and see the balance between them. The product spec is in [docs/spec.md](docs/spec.md).

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Drizzle ORM on Postgres (Neon), Better Auth, Resend for email, Vitest and Playwright for tests. Hosted on Vercel.

## Local setup

Requires Node 22 and a Postgres database (a Neon branch works well).

```bash
npm ci
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string for development. For Neon, use `sslmode=verify-full`. |
| `E2E_DATABASE_URL` | Separate database for Playwright runs, also with `sslmode=verify-full` for Neon. Falls back to `DATABASE_URL` if empty, so use a different one to avoid polluting dev data. |
| `BETTER_AUTH_SECRET` | Signing secret, at least 32 characters. Generate one with `openssl rand -base64 32`. |
| `BETTER_AUTH_URL` | Public base URL of the app, e.g. `http://localhost:3000`. Not needed on Vercel Preview, where the deployment URL is used. |
| `EMAIL_DRIVER` | `file` locally (emails are written to disk), `resend` in production. |
| `RESEND_API_KEY` | Resend API key. Required only when `EMAIL_DRIVER=resend`. |
| `EMAIL_FROM` | Sender address on a Resend-verified domain. Required only when `EMAIL_DRIVER=resend`. |
| `E2E_MAIL_DIR` | Directory where the `file` driver writes emails. Defaults to `.e2e-mail`. |
| `RECEIPT_STORE` | Where payment receipt photos go: `file` locally, `cloudinary` in production. When unset, receipts are off and the payment form has no photo field. |
| `RECEIPT_DIR` | Directory where the `file` store writes receipts. Defaults to `.e2e-receipts`. |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name. Required only when `RECEIPT_STORE=cloudinary`. |
| `CLOUDINARY_API_KEY` | Cloudinary API key. Required only when `RECEIPT_STORE=cloudinary`. |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret. Required only when `RECEIPT_STORE=cloudinary`. |

Then apply migrations and start the dev server:

```bash
npm run db:migrate
npm run dev
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server on port 3000. |
| `npm test` | Run unit and integration tests (Vitest). |
| `npm run e2e` | Run Playwright tests. Starts its own dev server on port 3100 against `E2E_DATABASE_URL`, which must be migrated first (see below). With `CI=true` it starts the production server instead (what CI runs), so build it first with `NEXT_DIST_DIR=.next-e2e npm run build` (PowerShell: `$env:NEXT_DIST_DIR='.next-e2e'; npm run build`). |
| `npm run db:generate` | Generate a migration from schema changes. |
| `npm run db:migrate` | Apply pending migrations to `DATABASE_URL`. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Generate Next.js types and run `tsc`. |
| `npm run build` | Production build. |

Migrate the e2e database before the first run. These read `E2E_DATABASE_URL` from `.env.local` and use it as `DATABASE_URL` for that one command (drizzle-kit does not override a `DATABASE_URL` that is already set).

Git Bash:

```bash
DATABASE_URL="$(grep '^E2E_DATABASE_URL=' .env.local | cut -d= -f2-)" npm run db:migrate
```

PowerShell:

```powershell
$env:DATABASE_URL = (Select-String -Path .env.local -Pattern '^E2E_DATABASE_URL=(.*)').Matches[0].Groups[1].Value; npm run db:migrate; Remove-Item Env:DATABASE_URL
```

## Deploying

Deployment is on Vercel, with the database on Neon and email through Resend. `vercel.json` pins the region to `sin1`, and the `vercel-build` script runs `npm run db:migrate` before `next build`, so every deploy applies pending migrations to the database it is built against. Because migrations run before the build, a failed build or an instant rollback leaves the previous code running against the new schema, so keep every migration additive (add columns and tables, never drop or rename in the same release). Migrations use `DATABASE_URL_UNPOOLED` when it is set (Neon's Vercel integration sets it), otherwise `DATABASE_URL`.

Checklist:

1. Push the repo to GitHub.
2. In Vercel, create a project from that GitHub repo.
3. Add the Neon integration to the Vercel project. It sets `DATABASE_URL` and gives each preview deployment its own database branch. Check that the connection string uses `sslmode=verify-full`.
4. In Resend, add and verify a sending domain (DNS records) before going live. Create an API key.
5. In Vercel (Project → Settings → Environment Variables), set these variables. Pull requests build as Preview deployments and `master` builds as Production. The build checks every required variable, so a variable missing from either environment fails that environment's build.

   | Variable | Production | Preview | Value |
   | --- | --- | --- | --- |
   | `BETTER_AUTH_SECRET` | yes | yes | 32+ characters. Use a different value for each environment, so preview sessions don't work in production. |
   | `BETTER_AUTH_URL` | yes | **no** | The production domain. Leave it unset for Preview: previews use their own `VERCEL_BRANCH_URL`, so the email link, invite links and Better Auth's origin check all point at the preview. |
   | `EMAIL_DRIVER` | yes | yes | `resend`. Don't use `file` on Vercel: its filesystem is read-only, so sign-in emails would fail. |
   | `RESEND_API_KEY` | yes | yes | A Resend API key. |
   | `EMAIL_FROM` | yes | yes | An address on the verified domain. |
   | `RECEIPT_STORE` | yes | yes | `cloudinary`. Don't use `file` on Vercel (read-only filesystem). If unset, receipts are off. |
   | `CLOUDINARY_CLOUD_NAME` | yes | yes | From the Cloudinary dashboard. |
   | `CLOUDINARY_API_KEY` | yes | yes | From the Cloudinary dashboard. |
   | `CLOUDINARY_API_SECRET` | yes | yes | From the Cloudinary dashboard. |

   Vercel reads these when it builds, so redeploy after adding or changing one.
6. Deploy and confirm the build log shows the migrations running.
7. Check manually on real devices:
   - Android Chrome: sign in by tapping the link in the sign-in email (6-digit code plus link).
   - iPhone Safari: sign in by typing the 6-digit code from the sign-in email.
   - The sign-in email lands in the Gmail inbox, not spam.
   - Create a group, add a placeholder, and share the link to Messenger with the Share button.
   - A second person opens the link inside Messenger's in-app browser, signs in with the code, and claims the placeholder.
   - The session survives closing and reopening the browser.
