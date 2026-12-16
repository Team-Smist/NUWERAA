# Developer Setup and Monorepo Rules

## One shared structure

All five members use the same private repository: `https://github.com/Team-Smist/NUWERAA`. Each developer clones it to their own machine and works on a separate feature branch. Do not create independent project structures, repository forks as the integration source, separate Prisma schemas or separate migration histories.

## Toolchain verified in this project

- Node.js 24.22.0 (reported locally)
- npm 11.19.1 (reported locally)
- Prisma ORM/Client 7.10.1
- PostgreSQL 18.7 (local inspected database)

Check locally with:

```powershell
node --version
npm --version
npx prisma --version
```

## Clone / update workflow

```powershell
git clone https://github.com/Team-Smist/NUWERAA.git
cd NUWERAA
git switch main
git pull --ff-only origin main
npm ci
```

Before changing branches, ensure the working tree is clean. Never discard uncommitted work without review.

Create a feature branch from current main:

```powershell
git switch -c feature/member-XX-short-task-name
```

Use one task per branch/PR where practical. Before PR:

```powershell
npm run db:validate
npm run typecheck
npm run build
npm test
git diff --check
git status --short --branch
```

All work enters `main` through reviewed pull requests. Pull latest main before starting a new task. Do not commit `.env`, credentials, generated client output or local database dumps.

## Install, build and test commands

```powershell
npm ci
npm run db:format
npm run db:validate
npm run db:generate
npm run typecheck
npm run build
npm test
```

Start each app in a separate VS Code terminal:

```powershell
npm run dev:api
npm run dev:customer
npm run dev:control
```

Local URLs:

- API liveness: `http://127.0.0.1:3000/api/v1/health/live`
- API readiness: `http://127.0.0.1:3000/api/v1/health/ready` (expected HTTP 503 until DB/worker checks are integrated)
- Customer Web: `http://127.0.0.1:5173`
- Control Console: `http://127.0.0.1:5174`

If a Vite app shows a blank page after dependency changes: inspect Chrome DevTools Console, stop the affected Vite server with Ctrl+C, pull current main, restart with `npm run dev:customer -- --force` or `npm run dev:control -- --force`, then hard-refresh with Ctrl+Shift+R.

## Shared architecture rules

- Frontend: React + Vite + TypeScript (Customer Web and Control Console separate).
- Backend: NestJS modular-monolith REST API.
- Database: PostgreSQL + one canonical Prisma schema + one ordered migration stream.
- Shared types/contracts: `packages/shared`.
- One common CI/test approach.
- Background worker/scheduler and optional approved adapters remain within the agreed architecture.
- Do not introduce Kafka, Redis, a warehouse or additional microservices without concrete approved need.

## Environment/security

Copy `.env.example` to a root `.env` for local development. `.env` must remain ignored. This package intentionally contains no `.env`, passwords, tokens, TOTP secrets, recovery codes or provider credentials. Rotate a real credential if it was exposed in screenshots; never put the credential in the issue/PR or source archive.

## Database safety

The existing local `nuweraa` DB is empty of application tables and has no `_prisma_migrations` table based on read-only inspection. Preserve it. Never run `migrate reset`, `db push`, or candidate invariant SQL against it. Use a separate disposable `nuweraa_migration_test` database for migration replay after the model/invariants/enforcement plan is reviewed.

## Schema ownership

There is one canonical `prisma/schema.prisma`. Feature owners propose bounded changes, obtain affected-owner review, and use the same ordered migration stream. One owner creates each migration after review; all others pull it after merge. Never use an independent local schema or apply a migration directly to a shared/protected DB.
