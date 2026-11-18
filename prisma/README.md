# NUWERAA Prisma Database

## Canonical schema location

- `schema.prisma` — initial physical-schema draft derived from the user-approved NUWERAA v1.5 Canonical Master ERD.
- `manual-invariants.candidate.sql` — candidate PostgreSQL CHECK constraints, partial unique indexes and audit immutability notes. This is **not an approved migration** and must not be run directly.
- `migrations/` — the single ordered migration history will be created only after the schema review and Prisma/PostgreSQL validation gates pass.

## Current status

The ERD-to-schema static reconciliation passes (81/81 models, 180/180 foreign-key mappings and 156/156 distinct relationship pairs). Prisma CLI `format`, `validate` and `generate` have not been verified, and no PostgreSQL migration has been generated or applied. See [the schema review register](../docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md) and [schema status](../docs/database/ERD_APPROVAL_AND_SCHEMA_STATUS.md).

## Required validation before the first migration

1. Resolve or explicitly disposition all items in `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md`, including provisional composite unique constraints, tenant consistency, temporal rules, alert escalation recipient semantics, recovery, evidence and audit invariants.
2. Install the selected Prisma 7.10.1 toolchain using the repository-approved workspace/package-manager setup. Prisma 8 is not the baseline for this draft.
3. Run Prisma `format`, `validate` and `generate` against `schema.prisma` and record the exact tool versions/results.
4. Review and select the candidate statements in `manual-invariants.candidate.sql`; do not apply the whole file blindly.
5. Generate the initial migration and replay it against a disposable PostgreSQL database. Verify constraints, indexes and tenant-isolation negative cases.
6. Commit the initial migration and test evidence through a pull request. Keep one ordered migration stream for the whole team.

Do not reset shared or production data as part of validation. Do not commit `.env` files, credentials, database dumps or generated client output.
