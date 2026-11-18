# NUWERAA Prisma Database

## Canonical schema location

- `schema.prisma` — initial physical-schema draft derived from the user-approved NUWERAA v1.5 Canonical Master ERD.
- `manual-invariants.candidate.sql` — candidate PostgreSQL CHECK constraints, partial unique indexes and audit immutability notes. This is **not an approved migration** and must not be run directly.
- `migrations/` — the single ordered migration history will be created only after the schema review and Prisma/PostgreSQL validation gates pass.

## Toolchain baseline

The root workspace pins Prisma ORM, Prisma Client and the PostgreSQL adapter to **7.10.1**. The repository uses the root `prisma7.config.ts` configuration and the following scripts:

```bash
npm install
npm run db:format
npm run db:validate
npm run db:generate
```

For migration development, configure a local `DATABASE_URL` in an untracked `.env` file (start from the safe root `.env.example`), provision a disposable PostgreSQL database, then run:

```bash
npm run db:migrate:dev
```

Never point schema experiments at shared or production databases. Do not commit `.env`, credentials, database dumps or generated client output. Generate and commit the lockfile through the agreed npm installation workflow so every developer uses a reproducible dependency tree.

## Current status

The ERD-to-schema static reconciliation passes (81/81 models, 180/180 foreign-key mappings and 156/156 distinct relationship pairs). Prisma CLI `format`, `validate` and `generate` have not been verified, and no PostgreSQL migration has been generated or applied. No lockfile is included yet because dependency installation did not complete in the preparation environment.

See [the schema review register](../docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md), [schema status](../docs/database/ERD_APPROVAL_AND_SCHEMA_STATUS.md) and [database engineering baseline](../docs/database/README.md).

## Required validation before the first migration

1. Resolve or explicitly disposition all items in `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`, including provisional composite unique constraints, tenant consistency, temporal rules, alert escalation recipient semantics, recovery, evidence and audit invariants.
2. Install dependencies using the repository's pinned workspace configuration and commit the generated `package-lock.json`.
3. Run Prisma `format`, `validate` and `generate` against `schema.prisma` and record the exact tool versions/results.
4. Review and select the candidate statements in `manual-invariants.candidate.sql`; do not apply the whole file blindly.
5. Generate the initial migration and replay it against a disposable PostgreSQL database. Verify constraints, indexes and tenant-isolation negative cases.
6. Commit the initial migration and test evidence through a pull request. Keep one ordered migration stream for the whole team.

## Shared ownership

There is one canonical `schema.prisma` and one ordered migration stream for all five feature owners. Domain-specific migration contributions must go through reviewed PRs and be integrated into this single history.
