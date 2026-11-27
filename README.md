# Preply: MCQ practice platform

Exam-focused MCQ practice: AI-generated or imported mock tests, a reliable timed test engine,
explanations, history, analytics, streaks, and weekly revision of wrong answers. The full
requirements are in [`mcq_practice_platform_build_spec.txt`](mcq_practice_platform_build_spec.txt).

**Status:** all spec phases (0–9) are implemented and tested against the local Supabase stack. See
[Known limitations](#known-limitations) before going to production.

## Stack

Next.js 16 (App Router, TypeScript) · Tailwind CSS v4 · shadcn/ui (Base UI) · Recharts ·
Supabase (Postgres, Auth with Google, RLS, Storage) · Zod · unpdf · Vitest · pgTAP · Playwright + axe.

AI providers are OpenAI and Gemini, called over plain HTTPS with no SDKs. They are chosen by server
config and are never exposed to users.

## Local setup

Prerequisites: Node 22+, npm, Docker.

```bash
npm install
npx playwright install chromium   # only for E2E tests

cp .env.example .env               # works as-is against local Supabase; put real values here
npx supabase start                 # Postgres, Auth, Storage, API; applies all migrations
npm run dev                        # http://localhost:3000
```

Two env files only:

- **`.env.example`** (committed): the template, prefilled with the standard local Supabase
  development keys. These are public demo keys that only work against `npx supabase start` on
  your machine. The tests read this file.
- **`.env`** (gitignored): the real values: your hosted Supabase project, AI keys, database
  password and Google OAuth client. The Supabase CLI also reads the Google values from it.

The app refuses to start if a required env var is missing or invalid (`src/lib/env.ts`,
checked at startup by `src/instrumentation.ts`).

> **npm optional-dependency bug** ([npm/cli#4828](https://github.com/npm/cli/issues/4828)): if
> Vitest or the build fails with _"Cannot find native binding"_ after `npm install <pkg>`, run
> `rm -rf node_modules package-lock.json && npm install`.

## Environment variables

| Variable                                                           | Required | Notes                                                                                                               |
| ------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes      | Public. Every user query runs under RLS.                                                                            |
| `SUPABASE_SECRET_KEY`                                              | yes      | Server only: question bank writes, credits, account deletion.                                                       |
| `APP_URL`                                                          | yes      | Public origin. OAuth returns to `$APP_URL/auth/callback`.                                                           |
| `AI_DEFAULT_PROVIDER`                                              | no       | `openai` (default) or `gemini`.                                                                                     |
| `OPENAI_API_KEY` / `GEMINI_API_KEY`                                | for AI   | Without a key for the chosen provider, AI generation is off and users get the self-generation prompt.               |
| `AI_DEFAULT_MODEL`                                                 | no       | Defaults: `gpt-4.1-mini` (OpenAI), `gemini-2.5-flash` (Gemini). Must support JSON output and image input (for OCR). |
| `OPENAI_BASE_URL`                                                  | no       | OpenAI-compatible gateway. The E2E tests point it at a local mock.                                                  |
| `AI_GENERATION_ENABLED`                                            | no       | Set `false` during a provider outage. Import, practice and revision keep working.                                   |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET`              | local    | Read by `supabase/config.jsonc` from `.env` (local stack). Production: set in the Supabase dashboard.               |

## Google OAuth

1. Google Cloud Console → Credentials → OAuth client ID (Web application).
2. Authorized redirect URIs: the **Supabase** callback, not the app's.
   - Local: `http://127.0.0.1:54321/auth/v1/callback`
   - Production: `https://<project-ref>.supabase.co/auth/v1/callback`
3. Local: put the ID and secret in `.env`, then `npx supabase stop && npx supabase start`.
4. Production: Supabase Dashboard → Authentication → Providers → Google. Under URL Configuration, set the
   **Site URL** to `APP_URL` and add `<APP_URL>/**` to the Redirect URLs.

Keep email/password sign-in disabled in production (Google only). Locally it stays on because the E2E
tests use it.

## Scripts and tests

| Command                                                  | What it runs                                                                                                                                                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev` / `build` / `start`                        | Next.js                                                                                                                                                                                                                   |
| `npm run lint` · `typecheck` · `format` / `format:check` | ESLint · route typegen + `tsc` · Prettier                                                                                                                                                                                 |
| `npm test`                                               | Unit tests: question validation, prompt builder and injection, providers, generation retries, dedupe and answer-key check, streaks and heatmap, file detection and extraction                                             |
| `npm run test:db`                                        | pgTAP: RLS with two users, test engine, scoring, analytics and time zones, credits ledger, revision, storage privacy                                                                                                      |
| `npm run test:integration`                               | Against local Supabase: concurrent credit reservations, racing submits and saves, analytics timing over 3,000 tests                                                                                                       |
| `npm run test:e2e`                                       | Playwright, desktop + mobile: import → take → refresh → submit → review, auto-submit, offline sync, AI generation with credits and refunds, references, revision, history and analytics, account deletion, axe WCAG scans |
| `npm run db:types`                                       | Regenerate `src/lib/supabase/database.types.ts`                                                                                                                                                                           |

Integration and E2E tests use the local values in `.env.example` and refuse to run against anything
but a local Supabase URL, so `.env` can point at your real project safely. E2E runs a production build on port 3100. AI calls go to `e2e/mock-openai.mjs` and never to a real
provider.

## Architecture

```
src/
  proxy.ts               Session refresh; default-deny redirect (401 JSON for /api)
  app/(public)/          Terms, privacy, support
  app/login, auth/       Google sign-in, PKCE callback, sign-out
  app/(app)/             Dashboard, create test, import, history, analytics, revision, results, settings
  app/(focus)/tests/[id] Distraction-free test runner (no nav)
  app/api/               Job status polling, uploads, signed file URLs, health
  lib/questions/         Canonical MCQ schema + validation (shared by browser, import and AI paths)
  lib/ai/                Prompt builder (single source), providers, generation, background jobs
  lib/references/        Magic-byte detection, PDF text, image OCR, storage
  lib/analytics/         Streaks, heatmap, data access
supabase/migrations/     Schema, RLS, functions (source of truth)
supabase/tests/          pgTAP
```

### Security model

- **Reads** use the user's session (publishable key) under RLS.
- **Writes** go only through database functions (`start_test`, `save_answers`, `submit_test`,
  `start_revision`, …) or the server's service role. Clients have no direct write access to sessions,
  scores, attempts, answer keys, credits or the question bank.
- **Answer keys:** `question_bank` is not client-readable. Each test stores an immutable snapshot, and its
  keys (`test_session_answer_keys`) become readable only after submission.
- **Scoring and timing are server-side.** Scores are computed in `submit_test`, which is idempotent and
  row-locked against concurrent saves. The deadline is `started_at + duration` from the database clock,
  and saves are rejected after it, with 15 seconds of grace. The browser countdown is display only.
- **Credits:** reserving credits and creating the job happen atomically. An idempotency key means retries
  never double-charge. Unused or failed reservations are refunded, and the balance always equals the
  ledger sum.
- **AI input:** user text and file content are wrapped in neutralized `UNTRUSTED` blocks, and output is
  validated with the same parser as user imports. Other users' questions are compared in the app only and
  never sent to a provider.
- **Uploads:** files are capped at 8 MB and their type is checked by magic bytes. They live in a private
  bucket under `<user_id>/` with storage RLS, are opened through 5-minute signed URLs, and are deleted after
  90 days.
- **Rendering:** question text is always rendered as plain text, never as HTML. Security headers are set in
  `next.config.ts`.

### Product rules

- **Scoring:** +1 / 0 / 0 by default, stored per session in `test_sessions.scoring`.
- **Accuracy:** correct ÷ answered, shown as N/A when nothing was answered.
- **Daily average:** the mean of per-test accuracy for that local day.
- **Activity and streaks:** a day counts when the user submits at least one test that local day (revision
  tests included). The current streak survives until the day ends. Tests that were generated but never
  started don't count.
- **Weekly revision:** questions answered wrong in the last 7 local days stay pending until they are
  answered correctly in a revision test. Revision attempts are extra rows; originals are never changed.
- **Duplicate prevention:**
  1. The prompt excludes the user's recent questions in the same scope.
  2. A SHA-256 fingerprint of the normalized question plus its option set is unique per owner and checked
     within each set.
  3. Generated questions are checked against the existing bank for the same exam and topic.
  4. The `question_type` and `topic_tag` fields are stored for coverage.
  5. Rejections are logged with the job.
- **Answer-key check:** the generating model writes the question, key and explanation in one pass and
  sometimes gets the key wrong, most often in reasoning (series, codes, seating, syllogisms). Each batch
  is therefore checked before saving:
  1. A free filter drops questions whose explanation names a different option or says the answer isn't
     among the options.
  2. A second call solves the remaining questions without seeing the key or explanation. Only questions
     where its answer matches the key are kept.
  3. Dropped questions are replaced by the next round. If the check call fails, the batch isn't used.

  Measured on one 25-question Hard reasoning test (gpt-5.6-luna): the check dropped 5 of 29 generated
  questions (4 genuinely wrong, 1 false alarm). AI cost went from about US$0.014 to $0.027 and the wait
  from about 55 s to 140 s, mostly because of the extra top-up rounds. Imported questions (pasted JSON,
  admin challenges) are not checked.

## Operations

- **Health:** `GET /api/health` reports database reachability and whether AI is configured. It returns 503
  when degraded.
- **Logs:** one JSON line per event. The main events are `generation.queued` / `completed` / `failed`
  (with counts, tokens and latency), `import.created`, `test.submit_failed`, `reference.processed` and
  `account.deleted`. Logs contain IDs and codes, never prompts, tokens or secrets.
- **Monitoring:** watch the generation success rate, `rejected_count`, refunds in `credit_transactions`, and
  submit failures.
- **Credits administration** (run as the service role in the SQL editor):

  ```sql
  update credit_settings set starting_credits = 100, cost_per_question = 1, max_jobs_per_hour = 10;
  select admin_adjust_credits('<user-uuid>', 50, 'Support credit', '<unique-key>');
  ```

- **Rate limits:**
  - AI generation: per user per hour (`credit_settings.max_jobs_per_hour`)
  - imports: 30 per hour
  - uploads: 20 per hour
  - authentication: Supabase Auth's own limits
- **Account deletion** (Settings): removes stored files, then deletes the auth user. Everything else
  cascades. Nothing is retained.

## Admin and challenges

- **Admins** have `profiles.role = 'admin'`. Every admin page and action checks this on the server, and
  non-admins get a 404. Users can't change their own role. To make an account an admin, run this in the
  Supabase SQL editor:
  `update profiles set role = 'admin' where email = 'someone@example.com';`
- **Admin panel** (`/admin`): user counts, active users, tests and accuracy; per-user scores, accuracy,
  credits and last activity; every challenge with its attempt count and leaderboard.
- **Challenges** (`/admin/challenges/new`): the admin publishes a fixed question set (same JSON and checks
  as Import) for **everyone** or **one user**. Each user gets **one ranked attempt**; retakes are unranked
  practice. Wrong answers still feed weekly revision.
- **Leaderboards:** one per challenge (`/challenges/[id]`), plus a combined one per exam and optional
  topic across public challenges (`/leaderboard`). Ranking: more marks first; with equal marks, less time
  wins. Other users appear as first name + last initial, never by email.
- **Email + password sign-in** is on the login page for operator-created accounts (like admins). There's
  no public sign-up form.

## Deployment

1. Create Supabase projects (dev, staging and prod where practical), then `npx supabase link --project-ref <ref>`.
2. Back up the database, then `npx supabase db push`. Run this as a controlled deploy step.
3. Configure Google OAuth and the URL settings as above, and turn off email sign-up.
4. Deploy Next.js to a Node host (for example Vercel) with the env vars above. The create-test route sets
   `maxDuration = 300`. Generation runs after the response (`after()`) within a 240-second budget, and
   stuck jobs are failed and refunded after 10 minutes.

**Rollback:** redeploy the previous build. Migrations only roll forward: to undo one, write a new
migration. Never edit an applied migration, and never run a destructive migration without a backup.

## Known limitations

- Real Google sign-in and real OpenAI/Gemini calls haven't been exercised. Tests use password sessions and
  a mock provider. Verify both with real credentials before launch.
- Semantic (embedding) duplicate detection isn't implemented. The spec lists it as post-MVP; exact
  fingerprints and the prompt exclusions are in place.
- Scanned PDFs aren't OCR'd; users are asked to upload page images instead. Images are OCR'd with the vision
  model.
- Logs correlate by job, session or user ID rather than a per-request ID. There is no error-tracking service
  wired in.
- No Content-Security-Policy header yet. The legal pages are placeholders.
- No admin UI: credits and settings are managed with SQL.
