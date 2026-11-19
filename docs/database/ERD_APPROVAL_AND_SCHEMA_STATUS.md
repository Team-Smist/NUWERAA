# NUWERAA v1.5 ERD Approval and Physical Schema Status

**Original ERD approval:** 18 November 2026  
**Status update:** 19 November 2026  
**Current repository baseline:** main at 11a6860  
**Approval:** The user explicitly approved the NUWERAA v1.5 Canonical Master ERD as the baseline for Prisma schema development on 18 November 2026.

## Approval scope

The approval authorizes derivation of the physical Prisma model from the integrated logical ERD. The ERD contains 81 entities and 156 distinct relationship-register pairs across ten draw.io pages. The seven additive ERD design clarifications ERD-CL-01 through ERD-CL-07 were separately approved by the user.

This approval does **not** mean that PostgreSQL migration testing, application implementation or production readiness have passed.

## Current physical-schema status

- prisma/schema.prisma is the initial physical-schema draft derived from the approved Master ERD.
- Static structural validation reports 81/81 models, 180/180 FK relation mappings and 156/156 relationship-pair reconciliation.
- PR #22 is merged. The schema now contains the organization-scoped composite relation slice: 24 relation fields across 13 child models, with composite parent keys on User, Team, KPIDefinition and OrganizationUnit.
- Prisma CLI format, validate and generate passed in a contributor-reported local environment on 19 November 2026 using Prisma 7.10.1, Node.js 24.22.0 and npm 11.19.1. This is not CI evidence.
- PostgreSQL migration has not been generated or applied; no migration replay has been demonstrated.
- Ownership-chain relations without tenant keys, SupportTicket tenant-to-organization consistency, candidate SQL invariants and two-tenant database tests remain pending.
- prisma/manual-invariants.candidate.sql remains a candidate file and must not be applied wholesale.

## Required next gate

1. Inspect and classify the existing local nuweraa database without deleting or modifying its data.
2. Resolve or explicitly disposition the engineering items in SCHEMA_REVIEW_AND_OPEN_ITEMS.md.
3. Agree the enforcement strategy for the remaining ownership-chain relations and SupportTicket consistency; do not silently add tenant columns or unreviewed generic triggers.
4. Select/approve candidate PostgreSQL invariants.
5. Generate the first migration and replay it against a disposable PostgreSQL database, not an uninspected existing/shared database.
6. Run two-tenant negative and same-tenant positive tests and record the results.
7. Commit the reviewed migration and evidence through a pull request.

All five feature owners must continue using this single canonical schema and one ordered migration stream. Full parallel domain implementation remains gated by the database foundation and security/tenancy acceptance criteria.
