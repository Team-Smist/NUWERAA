# NUWERAA Local Development Guide

## Requirements

- Node.js 24 or later.
- npm 10 or later.
- PostgreSQL for database integration and migration tests.

## Initial install and validation

Run from the repository root:

    npm ci
    npm run db:validate
    npm run db:generate
    npm run typecheck
    npm run build
    npm test

The same CI checks passed on [GitHub Actions run #6](https://github.com/Team-Smist/NUWERAA/actions/runs/44474159002) after PR #33. The contributor separately reported local npm test with 3 passed and 0 failed.

## Start applications

Start each application in a separate VS Code terminal:

    npm run dev:api
    npm run dev:customer
    npm run dev:control

Local URLs:

- API liveness: http://127.0.0.1:3000/api/v1/health/live
- API readiness: http://127.0.0.1:3000/api/v1/health/ready
- Customer Web: http://127.0.0.1:5173
- Control Console: http://127.0.0.1:5174

The API liveness route has been locally smoke-tested and returned the expected status ok/service nuweraa-api JSON response. The Customer Web and Control Console starter screens have also been confirmed rendering in the contributor's browser. The readiness route currently returns HTTP 503 intentionally because actual database and background-worker dependency checks are not yet integrated.

If the browser shows a blank page after a workspace package change:
1. Inspect Chrome DevTools Console.
2. Stop the affected Vite dev server with Ctrl+C.
3. Pull the latest merged main.
4. Restart the affected app with the force flag:
   - npm run dev:customer -- --force
   - npm run dev:control -- --force
5. Refresh the browser with Ctrl+Shift+R.

The Vite configs explicitly pre-bundle the linked CommonJS @nuweraa/shared workspace for development and retain the production Rollup CommonJS include rule.

## Environment and secrets

Copy the safe root .env.example to an ignored root .env only when configuring local values. Keep real credentials in .env; never commit them or paste them into issues, PRs, screenshots or chat. Confirm .env remains ignored with:

    git status --short --ignored -- .env

## Database safety

The existing local nuweraa database has no application tables and no Prisma migration history based on the contributor's read-only inspection. Preserve it. Generate/replay the first reviewed migration only against a separate disposable PostgreSQL database such as nuweraa_migration_test after schema and tenant-ownership rules have been reviewed.

Do not run prisma migrate reset, prisma db push, or candidate invariant SQL against the existing nuweraa database.

## Current scaffold limits

This is a runnable workspace scaffold, not a complete product. Authentication, invitations, MFA, backend authorization guards, tenant lifecycle/isolation, ingestion, KPI calculation, alerts, reports, billing, support/recovery, background workers, AI and platform operations remain feature implementation work. Shared actor-context types are compile-time contracts only; they do not enforce authorization or tenant scope.
