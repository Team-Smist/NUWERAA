# NUWERAA Clean Rebuild – Dependency-Ordered Implementation Plan

**Updated:** 19 November 2026  
**Decision baseline:** [Finalization Decision Log D-032–D-052](DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md)

This plan sequences implementation using the approved v1.2 customer baseline, the v1.4 Control Layer requirements, the audited five-member allocation and the finalization decisions recorded on 18 November 2026. Deferred production-policy items remain visible and must not be silently invented.

## Current progress snapshot — 19 November 2026

| Plan area | Current evidence | Status |
|---|---|---|
| Phase 0 — Source/governance | v1.4 source ZIP, source audit, decision log, open-decision register and five-member owner map are in the repository. | Baseline present; ongoing change control |
| Phase 1 — Integrated architecture/contracts | Master architecture, approved v1.5 ERD, work allocation and an initial shared TypeScript contract baseline are present. Detailed feature-specific API/event contracts and complete RTM remain incomplete. | Partial |
| Phase 2 — Data model/infrastructure | 81-model Prisma schema is present; PR #22 adds 24 organization-scoped composite relation fields. PR #32/#33 added and fixed the initial runnable API/frontend/shared workspace; CI run #6 passed Prisma validation, typecheck, builds and three smoke tests; contributor screenshots confirm local API liveness and both frontend screens. No PostgreSQL migration/replay or disposable DB verification exists yet. | Shared scaffold complete; database exit gate not met |
| Phase 3 — Security and tenancy foundation | The shared API shell and compile-time actor-context contracts exist, but authentication/MFA, runtime authorization guards, server-derived tenant context, tenant lifecycle enforcement and two-tenant API/database tests are not implemented. | Not started as feature implementation |
| Phase 4 — Domain implementation (parallel) | Shared workspace scaffold is available to all members. Database migration/ownership enforcement and Phase 3 security/tenancy exit gates are still unmet. Bounded independent logic and test preparation can proceed; database/security-dependent integration remains gated. | Not yet unblocked |
| Phase 5 — Integration/release evidence | Application, security, payment, performance and end-to-end suites are not present/run; UML rendering remains open. | Pending |

The simplified project roadmap's Phase C (parallel feature implementation) must not be treated as open solely because the ERD and Prisma CLI checks exist. Under this dependency-ordered plan, Phase 4 starts only after the Phase 2 exit gate **and** Phase 3 security/tenancy exit gate are satisfied. Members may perform bounded design, contract, fixture and test-planning tasks in parallel before then; see [Implementation Readiness and Parallelization](IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md).

The contributor inspected the existing local `nuweraa` database read-only on 19 November 2026: it has zero application tables and no Prisma migration table; local Prisma SELECT connectivity succeeded. Preserve it. Generate/replay the initial migration only against a separate disposable PostgreSQL database. PR #32/#33 have since completed the initial shared application scaffold; [Shared Foundation Verification Record](../development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md) records CI run #6 and local smoke evidence.

## Phase 0 – Source and governance baseline

- Preserve the original v1.4 Blueprint Pack ZIP byte-for-byte.
- Use the v1.4 Blueprint Pack as authoritative UML/requirements source; add approved changes as versioned derived artifacts.
- Use the 18 November 2026 decision log and open-decision register as the current derived decision record.
- All implementation branches start from current `main`; freeze historical branches until the team decides otherwise.
- Enable PR review and CI protection after an initial CI workflow exists.

**Exit gate:** source index, finalization decision log, open-decision register and five-member owner map are available and reviewed.

## Phase 1 – Integrated architecture and contracts

- Produce the integrated customer/platform context and component diagrams.
- Integrate the approved 1:1 Tenant-to-Organization relationship, suspended visibility/masking policy, platform permission matrix, RoleAssignment/RoleAssignmentScope model and canonical AuditEvent envelope.
- Define tenant context, API error/validation, pagination, audit event, notification event, subscription eligibility and AI request/response contracts.
- Define Control Layer domain entities and endpoint contracts for operator identity, tenant lifecycle, plans/subscriptions, support/recovery, deletion orchestration and operations/health.
- Identify affected carried-forward role-specific UML and add new versioned platform/cross-role diagrams without editing the archived ZIP.
- Map requirements to design/API/schema/test items in the Requirements Traceability Matrix (RTM).

**Exit gate:** shared module and authorization contracts are internally consistent; all deferred items have an explicit fail-closed or production-gated treatment.

## Phase 2 – Canonical data model and infrastructure skeleton

- Produce one integrated logical Master ERD for customer and platform domains, then derive role-specific projections.
- Include one-to-one Tenant-to-Organization linkage; separate customer/platform identities; RoleAssignment and RoleAssignmentScope; separate TeamLeaderAssignment and TeamMembership; billing and support/recovery domains; canonical AuditEvent; KPI truth entities and source/mapping/quality lifecycle.
- Reconcile all four existing role ERDs against the integrated model. Retain an ERD discrepancy register showing each resolved mismatch.
- Create one canonical Prisma schema and one migration stream. The old 46-model draft is not the schema baseline.
- Agree migration ownership: feature owners contribute bounded domain migrations, shared schema changes require affected-owner review, and all migrations are applied in one ordered stream.
- The initial workspace manifests/scripts, safe `.env.example`, API liveness/fail-closed readiness routes, basic shared-contract tests and GitHub Actions CI are now implemented by PR #32/#33. Maintain these as the single shared foundation; do not create per-member workspaces or schemas.
- Integrate actual database/worker readiness checks and structured logging; add local Mailpit, MinIO and ClamAV support; integrate OpenMetadata and the OpenAI adapter through configured interfaces.

**Exit gate:** Prisma validation and migration tests pass on a disposable development database; local environment instructions are reproducible. Do not reset shared or production data.

## Phase 3 – Security and tenancy foundation (Member 01 accountable)

- Customer and platform identity boundaries, first bootstrap processes, invitation activation, TOTP MFA and recovery enforcement.
- Implement the approved platform Role + Scope + Permission matrix with default deny.
- Implement customer RoleAssignment/RoleAssignmentScope resolution and server-derived tenant context.
- Implement Organization/OrganizationUnit/Team, membership/history and one-to-one Tenant mapping.
- Implement tenant provisioning, lifecycle, payment/manual suspension behavior and terminal DEACTIVATED state.
- Implement suspended read-only serializers, field masking and deny rules across APIs, queries, workers, exports, uploads, evidence and AI.
- Implement deletion request/approval/retention-check workflow; irreversible execution stays disabled while D-035 is deferred.
- Run cross-tenant IDOR/BOLA, tenant-context spoofing, authorization and lifecycle negative tests.

**Exit gate:** API-level tests prove platform/customer separation, default-deny permissions, mandatory MFA, server-derived tenant scoping and correct suspended/terminal lifecycle behavior.

## Phase 4 – Domain implementation (parallel after shared contracts and schema baseline)

All members own UI, API/backend, bounded database changes, integrations, tests, documentation and demo evidence as set out in the audited work distribution.

- **Member 01:** customer/platform identity, roles/scopes, Organization/OrganizationUnit/Team, tenant lifecycle, access gating and deletion authorization.
- **Member 02:** CSV/Excel and connector waves, source configuration/tests, raw validation, semantic mapping, OpenMetadata quality profiling, support tickets and recovery-case workflow.
- **Member 03:** formula DSL, deterministic KPI engine, effective-dated targets/statuses/breaches, dashboards, plans/subscriptions, seven-day trial and PayHere recurring/webhook/reconciliation adapter.
- **Member 04:** alert lifecycle, escalation, root cause/follow-up, notifications, PDF/CSV reports/exports, shared AuditEvent conventions and customer/platform audit views.
- **Member 05:** shared OpenAI adapter, safe request/response/fallback, AI experiences including hierarchy drafts, Control Console operational features, health, worker/scheduler and incident operations. The initial Control Console shell and shared workspace scaffold are Team Lead / Member 01 deliverables and are already merged.

**Exit gate:** feature unit/API/security tests pass; tenant context, event schemas, error conventions, audit and migration integration are consistent.

## Phase 5 – End-to-end integration and release evidence

- Verify suspended read-only visibility/masking and mutation/export/evidence/upload/AI denial.
- Verify PayHere recurring trial, explicit consent, USD charging/LKR settlement configuration as applicable, webhook signature/checksum, idempotency, failure grace and reconciliation. Live account behavior is a production gate.
- Verify role-based recovery, deletion approval/retention gate, audit completeness/audit-of-audit, AI safety and fallback.
- Compile/render and visually inspect all 42 source diagrams plus every new versioned diagram.
- Run unit, integration/API, security, performance and end-to-end suites; document reproducible results.
- Complete production hosting/email/secrets/monitoring configuration, retention policy, backup/restore runbook and supervisor release evidence before production deployment.

**Exit gate:** test evidence, rendered UML evidence, deployment/restore runbook, and explicit disposition of all deferred/production gates are recorded. No unsupported completion claims.

## Collaboration rules

- One feature branch per bounded member feature, created from current `main`.
- All changes through pull requests; no direct feature commits to `main`.
- Every PR links affected requirement IDs, API/schema/UML/test evidence and unresolved decision impacts.
- Feature owners own their domain migrations; shared schema changes require review from affected owners and one ordered migration workflow.
- Use one canonical Prisma schema and one migration stream; never create competing schema files for each member.
- Keep credentials/secrets out of source control. Never use destructive Git or database reset commands as routine cleanup.


**Execution update — 19 November 2026:** the initial shared workspace scaffold has been merged through PR #32 and the Vite development fix through PR #33. CI run #6 passed; local API liveness and both frontend screens were confirmed by contributor screenshots. The database migration and Phase 3 security/tenancy gates remain open. The Team Lead / Member 01 owns the scaffold and now owns the identity/authorization/tenant implementation; Member 05 consumes the scaffold and implements AI adapter and platform-operations features. See [Shared Foundation Verification Record](../development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md).
