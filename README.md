# Dotty

A hosted web app where one person runs a team of AI bots inside a calm, isometric office.
Design spec and decisions: [`docs/plans/dotty-v1.md`](docs/plans/dotty-v1.md).

## Build status

| Step | Scope | Status |
|---|---|---|
| 1 | Scaffold: Next.js 16, Tailwind 4, shadcn/ui (Field), Supabase clients, env | Done |
| 2 | Core migrations + DB invariants + SQL tests | Done (`0001`–`0003`) |
| 3 | Sign up / sign in, onboarding, `create_workspace` seed | Done |
| 4 | Team list, department dialog, bot dialog (zod + Field), reorder, delete-with-move, per-bot apps (D16 field) | Done |
| 5 | 3D office (elevator viewport, render tiers, D22 open-at setting) | Next |
| 6 | Chat Step A (threads, New chat divider, question cards, quick ask Head, AI Gateway) | |
| 7 | Agent tools: `appToolsFor`, `request_app_access`, access cards, approval gate | |
| 8 | Approvals inbox, schedules + recap, Telegram, Engineering sandbox + GitHub App | |

## Setup

1. Create a Supabase project and apply the migrations in order:
   `supabase/migrations/0001_core.sql`, `0002_invariants.sql`, `0003_team_functions.sql`
   (Supabase SQL editor, or `npx supabase db push` with a linked project).
2. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `COMPOSIO_API_KEY` is optional for now: without it the
   bot dialog's Apps field says app connections aren't set up yet.
3. In Supabase Auth → URL configuration, add `<your-site>/auth/confirm` as a redirect URL
   (used by the email confirmation link).
4. Install and run:

```bash
npm install
```

```bash
npm run dev
```

## Checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

```bash
npm run test:db
```

`test:db` creates a throwaway database on a local Postgres 15+ (`$PGTEST_URL`, default the local
socket), applies a small Supabase stub plus the migrations, and runs `supabase/tests/*.test.sql`.
