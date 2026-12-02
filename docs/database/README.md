# NUWERAA Database Engineering Baseline

This directory contains the approved logical data model and the initial physical Prisma schema draft derived from it. The initial schema has passed local Prisma CLI checks, but it is not yet a migration-approved or production-ready database baseline.

- [Member 01 — Admin Coverage Delegation Decision NWR-OWN-002](ADMIN_COVERAGE_DELEGATION_DECISION_v1.0.md) — approved design for absent/covering Admin identity, tenant consistency, effective time, delegated scopes and permissions.
- [Decision and Ownership Status Reconciliation — 2 December 2026](PROJECT_DECISION_AND_OWNERSHIP_STATUS_2026-12-02.md) — canonical approved decisions, owner/PR provenance, completed work and remaining implementation gates; prevents repeated design reviews.
- [Local PostgreSQL Environment Readiness Handover — 2 December 2026](LOCAL_POSTGRESQL_ENVIRONMENT_HANDOVER_2026-12-02.md) — current workstation evidence; Docker/SQL discovery is complete and should not be repeated without new evidence.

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

The first ERD-derived Prisma draft is maintained in prisma/schema.prisma. Candidate PostgreSQL constraints/indexes are separately maintained in prisma/manual-invariants.candidate.sql.

Review blockers and validation boundaries are listed in Schema Review and Open Items, Static Validation, Schema Draft Report and Tenant Isolation Integrity Review.

## Current verified status — 19 November 2026

- Logical ERD static model checks: PASS for the checks enumerated in the ERD report.
- Prisma static source reconciliation: PASS (81/81 models, 180/180 FK mappings, 156/156 relationship pairs).
- Prisma schema inventory: 81 models and 29 enums.
- PR #22 merged: 24 organization-scoped composite relation fields are present in 13 child models.
- Prisma CLI format, validate and generate: PASS in a contributor-reported local environment on 19 November 2026 using Prisma 7.10.1, Node.js 24.22.0 and npm 11.19.1. This was not a CI run.
- PostgreSQL initial migration generation/replay: NOT RUN.
- Ownership-chain enforcement and two-tenant database negative/positive tests: NOT RUN.
- Existing local database named nuweraa was reported by the project owner but has not yet been inspected in this session.

Therefore the physical schema remains a draft pending schema review, PostgreSQL migration generation/replay and database-level tenant-isolation tests. Do not apply the candidate SQL directly. Do not drop/reset the existing nuweraa database or point migration experiments at it until its contents and data status have been inspected.

## Shared ownership rule

There is one canonical prisma/schema.prisma and one ordered migration history for all five feature owners. Members may contribute bounded domain changes through reviewed PRs; shared schema changes require affected-owner review. Never create competing Prisma schemas or independently applied migration histories.

## Obsolete sources

The historical 46-model Prisma draft is obsolete and is not part of this repository baseline. Do not restore or use it as canonical. The approved v1.5 ERD, decision log and source precedence remain controlling where requirements or historic role diagrams differ.

## AuditEvent actor/scope decision addendum

See [AuditEvent Actor, Scope and Integrity Decision Addendum](AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md) for the user-confirmed CUSTOMER / PLATFORM / SYSTEM identity and scope rules, hybrid enforcement decision, actor deletion policy, and remaining verification gates.
