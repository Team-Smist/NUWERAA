# DB-CR-04 — Persist Connection-Test Outcomes on `SourceValidationRun`

**Requested by:** Member 02 (Data Sources, Semantic Mapping, Data Quality & Support)
**Database change owner:** Member 01 (`agent-07`, sole database-definition owner)
**Related issue:** #50 — `[Member 02][P1] Complete database-backed data-source runtime after shared security foundation`
**Date:** 2026-12-28
**Status:** APPROVED & APPLIED — implemented by Member 01 (`agent-07`) with `runKind`, `metadata`, `chk_source_validation_run_kind`, and `(dataSourceId, runKind, startedAt)` index
**Change boundary:** Member 02 has not edited `prisma/schema.prisma`, migrations, invariant SQL or shared fixtures. This document is a persistence change request only.

---

## 1. Business reason

Issue #50 requires real external connector execution and persisted connection-test
outcomes distinct from data-quality validation results. The activation gate must
rely on an authoritative, persisted successful connection test rather than inferring
connection success from quality-run rows or a configuration-schema check.

The canonical ERD already describes `SourceValidationRun` as a
"connection/quality validation run" (`docs/database/erd/RELATIONSHIP_REGISTER.md`).
The current table has `overallStatus`, timestamps and policy version, but no
discriminator between a connection test and a quality run, and no sanitized
operational metadata (latency, error classification, discovered-field summary).

## 2. Affected workflow

1. Admin calls `POST /api/v1/data-sources/:id/connection-test`.
2. Server resolves trusted actor/tenant context, checks Role + Scope + Permission
   and an active `DataSourceAccessGrant`.
3. Connector executor opens a bounded, SSRF-guarded connection using the
   server-sealed credential reference.
4. The sanitized outcome is persisted and audited.
5. Only a persisted successful `CONNECTION` run can satisfy the connection-test
   prerequisite of the activation gate; mapping, quality-policy, validation and
   Super Admin approval gates remain independently enforced.

## 3. Proposed data shape (non-destructive refinement)

Add fields to the existing `SourceValidationRun` model rather than adding a new
model, preserving the canonical 81-model / 29-enum baseline enforced by
`scripts/verify-migration-policy.mjs`:

| Field | Type | Null | Default | Purpose |
|---|---|---|---|---|
| `runKind` | `String @db.VarChar(24)` | No | `"QUALITY"` | Discriminator: `QUALITY` or `CONNECTION`. Existing rows remain quality runs. |
| `metadata` | `Json? @db.JsonB` | Yes | — | Sanitized connection-test details: latency, sanitized error code/message, discovered-field count/summary. Must never contain credentials, tokens, connection strings or raw config secrets. |

Optional (M01 discretion):
- Index on `(dataSourceId, runKind, startedAt)` to support latest-test lookup.
- A table-level `CHECK` constraint restricting `runKind` to `('QUALITY', 'CONNECTION')`.
- `triggeredByUserId` / `testedByUserId` nullable FK to `User` with ownership
  consistency, if M01 prefers persisting the actor on the row instead of relying on
  the canonical `AuditEvent` record. If added, it must follow the existing
  cross-parent organization consistency rules (actor organization = DataSource
  organization).

No enums are added (keeps the 29-enum count). No existing columns, relations,
ownership FKs or `onDelete: Restrict` rules are relaxed.

## 4. Ownership path

- `SourceValidationRun.dataSourceId -> DataSource` remains the sole ownership
  inheritance path (`OWN-025`); the row is scoped through the DataSource's
  `organizationId`.
- Any optional actor column must resolve to the same organization as the DataSource.
- Service-layer authorization remains authoritative; a database FK does not grant
  permission to test a source.

## 5. Compatibility impact

- Existing quality runs default to `runKind = "QUALITY"`; existing query behavior
  can filter by `runKind` where needed and stays backward compatible.
- Existing `SourceValidationResult` continues to hold per-rule quality outcomes with
  `dataQualityRuleId`; connection tests create no quality-rule result rows.
- Canonical model/enum counts remain 81/29.
- The migration must be forward-only and replayed only on a disposable database by
  Member 01 under `D-054`.

## 6. Required tests (Member 01 + Member 02)

- Same-organization connection-test run persists and is readable only by an
  authorized actor in that organization.
- Latest successful connection-test run is selected by `runKind = "CONNECTION"` and
  `overallStatus = "PASSED"`; quality runs cannot satisfy the connection-test gate.
- Cross-tenant/out-of-scope source access is denied before persistence.
- `metadata` redaction test proves no credential/token/connection string is stored.
- Disposable PostgreSQL migration replay plus positive/negative constraint tests
  (if `runKind` CHECK or actor FK is added).
- Rollback/atomicity test for connection-test persistence + audit behavior.

## 7. Fallback if the change is deferred

If Member 01 does not accept the refinement before implementation, Member 02 will
not improvise schema changes. The fallback is to persist the outcome through the
existing `SourceValidationRun.overallStatus`/timestamps plus a documented
`qualityPolicyVersion` sentinel and canonical audit metadata, with explicit Member 01
agreement. The fallback will be recorded as a temporary limitation and must not be
represented as full #50 acceptance.
