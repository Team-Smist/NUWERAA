# Prisma Physical Schema Status — v1.6 Package Snapshot

> **Static repository snapshot:** The figures and migration-gate statements below describe `prisma/schema.prisma` as inspected at package commit `75b686815e742a65d5e516df9c5057ab2fa557bf` on 19 November 2026. They are not a live schema status feed. Before implementation or migration work, inspect the latest `main`, current schema, migration directory, open-item register and relevant PR/CI evidence.

**Schema path at the pinned baseline:** `prisma/schema.prisma` in the pinned private GitHub repository.  
**Toolchain:** Prisma ORM/CLI 7.10.1; PostgreSQL 18.7 was reported for the local instance.

## Draft status at the pinned baseline

- 81 Prisma models aligned to the 81-entity Master ERD.
- 29 enum types.
- 180 relation mappings.
- 17 composite unique constraints in the pinned draft.
- PR #22 added the first organization-scoped composite relation slice: 24 relation fields across 13 child models.
- Static schema checks and local Prisma `format`, `validate` and `generate` were reported as passing. CI also passed `npm run db:validate` after the shared workspace merge.

## Not yet migration-approved

- No `prisma/migrations` initial migration is present in the verified baseline.
- No PostgreSQL migration has been generated/replayed.
- Candidate CHECK constraints and partial unique indexes require review/disposition.
- The remaining ownership-chain and SupportTicket/AuditEvent consistency design requires affected-owner review.
- No positive same-tenant / negative cross-tenant database tests have been completed.

The candidate SQL is `prisma/manual-invariants.candidate.sql` and is explicitly NOT approved for direct execution. Review each invariant against the ERD, decisions and open-item register. Do not apply it wholesale.

## Safe procedure

1. Inspect `docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md` and `docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md` at the pinned main commit.
2. Produce a full ownership-chain table; obtain affected-owner approval for each chosen enforcement strategy.
3. Review candidate unique/CHECK rules; explicitly mark each accepted, rejected or deferred.
4. Generate one initial migration from the canonical Prisma schema only after review.
5. Provision a separate disposable PostgreSQL database such as `nuweraa_migration_test`.
6. Replay the migration and run same-tenant positive and cross-tenant negative tests there.
7. Commit one migration history via PR; all five members use that same schema and history.

## Links

- [Canonical Prisma schema](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/prisma/schema.prisma)
- [Prisma README / migration gates](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/prisma/README.md)
- [Schema review and open items](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md)
- [Tenant isolation integrity review](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md)
- [Candidate invariants — DO NOT RUN DIRECTLY](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/prisma/manual-invariants.candidate.sql)
