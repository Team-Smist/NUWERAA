# NUWERAA v1.5 ERD Approval and Physical Schema Status

**Recorded:** 18 November 2026  
**Repository baseline:** `main` at the time of integration  
**Approval:** The user explicitly approved the NUWERAA v1.5 Canonical Master ERD as the baseline for Prisma schema development on 18 November 2026.

## Approval scope

The approval authorizes derivation of the physical Prisma model from the integrated logical ERD. The ERD contains 81 entities and 156 distinct relationship-register pairs across ten draw.io pages. The seven additive ERD design clarifications ERD-CL-01 through ERD-CL-07 were separately approved by the user.

This approval does **not** mean that Prisma CLI validation, PostgreSQL migration testing, application implementation or production readiness have passed.

## Current physical-schema status

- `prisma/schema.prisma` is the initial physical-schema draft derived from the approved Master ERD.
- Static structural validation reports 81/81 models, 180/180 FK relation mappings and 156/156 relationship-pair reconciliation.
- Prisma CLI `format`, `validate` and `generate` have **not** been run successfully in the recorded build environment.
- No PostgreSQL migration has been generated or applied.
- `prisma/manual-invariants.candidate.sql` contains candidate CHECK constraints and partial unique indexes. It is deliberately labelled candidate and must not be applied until the schema review items are resolved.
- No migrations are included in this change.

## Required next gate

Resolve the engineering items in [SCHEMA_REVIEW_AND_OPEN_ITEMS.md](SCHEMA_REVIEW_AND_OPEN_ITEMS.md), install the pinned Prisma toolchain through the repository's agreed package-manager workflow, run Prisma format/validate/generate, review the candidate PostgreSQL invariants, then generate and replay the first migration on a disposable PostgreSQL database.

Only after those checks pass should the migration baseline be treated as ready for shared feature development. All five feature owners must continue using this single canonical schema and one ordered migration stream.
