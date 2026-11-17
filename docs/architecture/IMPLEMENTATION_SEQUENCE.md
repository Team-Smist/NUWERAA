# NUWERAA Clean Rebuild – Dependency-Ordered Implementation Plan

This plan sequences work using the v1.2/v1.3 customer baseline, v1.4 Control Layer requirements and audited five-member allocation. It does not add or close policy decisions.

## Phase 0 – Source and governance baseline

- Keep the original v1.4 ZIP unchanged in `docs/source-of-truth/`.
- Extract source documents/PlantUML to a review workspace when editing; never hand-edit the archived original.
- Review source precedence, version status, CL-OPEN-01..12 and cross-member ownership.
- Agree that all implementation branches start from current `main`; freeze historical branches until the team decides whether to delete them.
- Enable PR review and CI protection after an initial CI workflow exists.

**Exit gate:** source/index, architecture baseline, open-decision register and owner map reviewed by all five members.

## Phase 1 – Integrated architecture and contracts

- Finalize customer/platform trust boundaries and service/module ownership.
- Decide Tenant-to-Organization mapping and platform permission matrix workflow.
- Define tenant context, audit event envelope, notification event, subscription eligibility, API error/validation conventions and AI request context contracts.
- Confirm the single PostgreSQL/Prisma schema and migration review process.
- Identify every v1.3 diagram/API/domain model affected by v1.4 and schedule additive platform diagrams.

**Exit gate:** reviewed component/context diagram, module map, shared contracts and versioned decision updates; no open decision silently defaulted.

## Phase 2 – Integrated data model and infrastructure skeleton

- Complete one logical ERD covering customer and platform domains.
- Reconcile role logical projections with the shared core model; clarify RoleAssignment vs any distinct ScopeAssignment.
- Model tenant-bound vs platform-wide records and enforce tenant isolation in relational constraints/queries.
- Add the single canonical Prisma schema/migration structure.
- Configure local PostgreSQL, safe `.env.example`, root workspace manifests, scripts, logging, health and test harness.

**Exit gate:** Prisma validation and migration tests on a disposable development database; no destructive reset of shared/production data.

## Phase 3 – Security foundation (Member 01 accountable)

- Customer and platform identity boundaries, first bootstrap processes, invitation activation, TOTP MFA and recovery enforcement.
- Role + Scope + Permission evaluator and server-derived tenant context.
- Organization/OrganizationUnit/Team/membership/history services.
- Tenant onboarding/provisioning/lifecycle and customer-app gate.
- Cross-tenant IDOR/BOLA and tenant-context spoofing tests.

**Exit gate:** API-level security tests prove default-deny scope, mandatory MFA, platform/customer separation and lifecycle gating.

## Phase 4 – Domain feature implementation (parallel after shared contracts)

- Member 02: source/connector configuration, raw validation, semantic mapping, quality profiling, support ticket and recovery case workflow.
- Member 03: formula DSL, deterministic KPI engine, effective-dated targets/statuses/breaches, dashboards, plans/subscriptions/PayHere callbacks.
- Member 04: alert lifecycle, escalation, root cause/follow-up, notifications, reports/exports, audit views and shared audit event schema.
- Member 05: shared AI adapter, safe request/response orchestration/fallback, Control Console shell, health/worker/scheduler/incident operations.
- Member 01: continue identity, organization, platform operator, tenant-gating and deletion authorization integration.

**Exit gate:** each feature's unit/API/security tests pass; domain events and tenant context contracts are integrated.

## Phase 5 – End-to-end integration and release evidence

- Validate suspended read-only masking, no mutation/export and no KPI-truth changes.
- Verify PayHere signature/checksum, webhook idempotency, live merchant eligibility and agreed trial flows before production.
- Verify support/recovery, deletion retention/approval, audit-of-audit, AI safety and fallback.
- Compile/render and visually inspect all 42 source diagrams plus any approved new Control Layer diagrams.
- Run unit, integration/API, security and end-to-end suites; document reproducible evidence.

**Exit gate:** documented test results, rendered UML evidence, deployment/restore runbook, formal review/approval and unresolved-gate disposition.

## Collaboration rules

- One feature branch per bounded member feature, created from current `main`.
- All changes through pull requests; no direct feature commits to `main`.
- Every PR links affected requirement IDs, API/schema/UML/test evidence and unresolved decision impacts.
- Feature owner writes domain migrations; shared schema changes require review from affected owners and one agreed migration sequence.
- Keep credentials/secrets out of source control. Never use destructive Git or database reset commands as routine cleanup.
