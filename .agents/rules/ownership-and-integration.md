---
trigger: always_on
---
# Ownership & Integration Rules (v1.7 Reconciled)

## Phase A Foundations & Handover Gates (v1.7)
- **Member 01 (Team Lead):** Sole implementation owner for database definitions (`prisma/schema.prisma`, constraints, invariant SQL, migrations, shared DB fixtures, DB tests) + Tenant/Organization/OU/Team foundation (**Database Handover Gate**).
- **Member 02:** Sole implementation owner for shared customer `User` + platform `PlatformOperator` AuthN/AuthZ, MFA, sessions, trusted actor context, and default-deny R+S+P (**Authentication Handover Gate**). Reconcile Issue `#45` with M01 and M05 so M05 consumes M02's platform auth contract.

## Phase B Five Interface Workstreams & Retained Domain Ownership
Reference: `docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/05_MEMBER_WORK_PACKS/` and `06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`.
- **Member 01:** Interface = **Customer Super Admin** (`customer-web`) | Domain = Database sole owner; Tenant/Organization/OU/Team lifecycle & deletion approval.
- **Member 02:** Interface = **Customer Admin** (`customer-web`) | Domain = Shared AuthN/AuthZ; data sources, connectors, validation, semantic mapping, OpenMetadata quality profiling & SupportTicket/RecoveryCase workflow. *(Capacity risk flagged in v1.7; do not drop either domain without project-owner approval.)*
- **Member 03:** Interface = **Customer Team Leader** (`customer-web`) | Domain = Restricted formula DSL & deterministic KPI engine (`NUMERIC(20,6)`), targets, statuses, breaches, dashboards; configurable plans, 7-day trial, PayHere billing & eligibility facts.
- **Member 04:** Interface = **Customer Member** (`customer-web`) | Domain = Alert lifecycle (`OPEN → ACKNOWLEDGED → RESOLVED`), escalation, root cause/follow-up, notifications, PDF/CSV reports/exports, shared `AuditEvent` conventions & customer/platform audit views.
- **Member 05:** Interface = **Control Console** (`control-console`) | Domain = Shared OpenAI adapter & fallback, advisory anomaly cues (`rolling median + MAD`), worker/scheduler, health/readiness & platform incident operations. Consumes Team Lead's shared foundation & M02 platform auth; must not duplicate M01–04 domain tables or build competing workspaces.

## Integration & Contract Discipline
- All shared TypeScript contracts live in `packages/shared` (`@nuweraa/shared`) and follow the v1.7 Dependency Register (`D-01`–`D-11`) with `agent-03` + affected owner review before dependent implementation.
- Interface ownership never transfers authoritative domain rules; consumers always call the domain owner's approved service/contract.
