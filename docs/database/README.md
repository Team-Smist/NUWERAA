# NUWERAA Database Engineering Baseline

This directory contains the approved logical data model and the initial physical Prisma schema draft derived from it.

## Canonical logical model

- [Editable Canonical Master ERD (draw.io, 10 pages)](NUWERAA_v1.5_Canonical_Master_ERD.drawio)
- [Machine-readable Entity Inventory (81 entities)](erd/MODEL_INVENTORY.json)
- [Relationship Register (156 parent-child pairs)](erd/RELATIONSHIP_REGISTER.md)
- [User-approved ERD Clarifications ERD-CL-01–ERD-CL-07](erd/ERD_DESIGN_CLARIFICATIONS_USER_APPROVED.md)
- [Source Reconciliation and Discrepancy Register](erd/SOURCE_RECONCILIATION_AND_DISCREPANCY_REGISTER.md)
- [ERD Model Validation Report](ERD_MODEL_VALIDATION_REPORT.md)
- [ERD Validation JSON](ERD_MODEL_VALIDATION_REPORT.json)
- [ERD Approval and Physical Schema Status](ERD_APPROVAL_AND_SCHEMA_STATUS.md)

The editable Master ERD is the canonical logical source for entity attributes, PK/FK markers and Crow's Foot relationships. The four historic role ERDs remain role projections; they are not separate databases and must not be mechanically merged.

## Physical schema draft

The first ERD-derived Prisma draft is maintained in [`/prisma/schema.prisma`](../../prisma/schema.prisma). Candidate PostgreSQL constraints/indexes are separately maintained in [`/prisma/manual-invariants.candidate.sql`](../../prisma/manual-invariants.candidate.sql).

Review blockers and validation boundaries are listed in [Schema Review and Open Items](SCHEMA_REVIEW_AND_OPEN_ITEMS.md), [Static Validation](SCHEMA_STATIC_VALIDATION.json) and [Schema Draft Report](SCHEMA_DRAFT_REPORT.json).

## Current validation boundary

- Logical ERD static model checks: **PASS** for the checks enumerated in the ERD report.
- Prisma static source reconciliation: **PASS** (81/81 models, 180/180 FK mappings, 156/156 relationship pairs).
- Prisma CLI `format`, `validate` and `generate`: **NOT RUN / NOT VERIFIED**.
- PostgreSQL initial migration generation and replay: **NOT RUN**.
- Backend/API integration and runtime tests: **NOT RUN**.

Therefore, the Prisma schema is an initial physical-schema draft, not a migration-approved or production-ready database baseline. Do not apply the candidate SQL directly. Resolve the open review items and run the CLI/database gates before creating the first migration.

## Shared ownership rule

There is one canonical `prisma/schema.prisma` and one ordered migration history for all five feature owners. Members may contribute bounded domain changes through reviewed PRs; do not create separate competing Prisma schemas or independently applied migration histories.

## Obsolete sources

The historical 46-model Prisma draft is obsolete and is not part of this repository baseline. Do not restore or use it as canonical. The approved v1.5 decision log and source precedence remain controlling where requirements or historic role diagrams differ.
