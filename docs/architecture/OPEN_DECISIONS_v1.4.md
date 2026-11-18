# NUWERAA v1.4 – Open Decision Register

**Register updated:** 18 November 2026  
**Governing decision record:** [NUWERAA v1.4 Finalization Decision Log – 18 November 2026](DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md)  
**Source:** `NUWERAA_05_Control_Layer_Requirements_Baseline_v1.4.md` §15, supplemented by explicit project decisions D-032–D-052.

## Status convention

- **CLOSED:** A project decision is explicitly approved and recorded. Implementation and tests are still required.
- **PARTIALLY RESOLVED / DEFERRED:** The architecture/workflow is approved, but policy values or external facts remain open.
- **VERIFICATION GATE:** A decision has been made, but evidence/testing is required before production or release.
- **USER-REPORTED:** Approval was explicitly reported by the project team but supporting evidence has not been stored in the repository.

The original v1.4 source-pack open-decision list is preserved inside the ZIP unchanged. This derived register records the current status; it does not rewrite historic source files.

## 1. Original CL-OPEN decisions

| ID | Current status | Recorded disposition | Remaining work / release gate |
|---|---|---|---|
| CL-OPEN-01 | **CLOSED — D-033** | Suspended tenants: authorized read-only KPI values, statuses, targets, trends/history and non-sensitive quality summaries. Mask personal/financial identifiers; withhold raw records, evidence and credentials/secrets. Block mutations, exports, evidence retrieval, uploads and AI. | Implement field-level serializers/query policies and negative authorization tests. |
| CL-OPEN-02 | **CLOSED — D-034** | Platform Super Admin, Support Agent and Operations Agent permissions/scopes defined using least privilege and default deny. | Implement platform guards and API/query tests; no UI-only enforcement. |
| CL-OPEN-03 | **PARTIALLY RESOLVED / DEFERRED — D-035** | Existing defaults: evidence 12 months after case resolution; audit configurable, one-year default; backups 30 days. Other category schedules, legal holds and deletion verification are deferred. | Permanent tenant deletion execution remains disabled until the complete retention/hold/backup/deletion-verification policy is approved. |
| CL-OPEN-04 | **CLOSED — D-036** | No independent second approver for MVP. Platform Super Admin approval plus retention checks and audit are required. | Enforce D-035 gate before irreversible execution. |
| CL-OPEN-05 | **CLOSED — D-037** | Role-based identity verification and approval; recovery action expiry 30 minutes. | Implement verified email/organization-contact evidence, approvals, single-use expiry and audit. |
| CL-OPEN-06 | **CLOSED AS PROJECT DECISION; PRODUCTION VERIFICATION GATE — D-038/D-041** | Team reports merchant, sandbox and USD recurring eligibility confirmed. PayHere Recurring API selected; seven-day trial and explicit recurring-payment consent. USD customer charges with LKR payout accepted. | Retain evidence of merchant capability and pass account-specific sandbox/live payment, notification and reconciliation tests before production activation. |
| CL-OPEN-07 | **CLOSED FOR MVP POLICY — D-039/D-040** | Seven-day read-only payment-failure grace; configurable/provider-aligned retries; refunds/chargebacks manual review; upgrade/downgrade next billing period without proration; cancellation at paid-period end. | Verify exact provider retry behavior and webhook states; do not hard-code unverified provider behavior. |
| CL-OPEN-08 | **CLOSED — D-042** | Tenant lifecycle and payment/manual suspension reactivation rules defined. Payment-related suspension can reactivate after verified payment/eligibility; manual suspension requires authorized Platform Super Admin action; DEACTIVATED is terminal. | Implement transition guards, reason metadata and lifecycle tests. |
| CL-OPEN-09 | **PARTIALLY RESOLVED / DEFERRED — D-040** | Configurable plan/version/price/limit model; no proration for MVP. | Exact plan names, prices, usage/features limits and tax treatment remain deferred/configurable; no commercial values may be invented. |
| CL-OPEN-10 | **PARTIALLY RESOLVED / DEFERRED — D-050** | Local development stack and frontend/backend/database choices approved. | Production hosting, email provider, managed secrets, monitoring targets and deployment/restore runbook remain deferred. |
| CL-OPEN-11 | **USER-REPORTED APPROVAL — D-052** | Team reports that supervisor and team formally approved the v1.4 architecture and audited work distribution. | Store meeting minutes, approval email or signed evidence when available. Until then mark provenance as user-reported, not independently verified. |
| CL-OPEN-12 | **VERIFICATION GATE** | Static source checks were recorded previously; actual PlantUML compilation/rendering and visual inspection are not yet verified. | Compile/render/visually inspect all 42 source diagrams plus new diagrams; run runtime security, payment and E2E tests. |

## 2. Additional engineering decisions resolved

| Integration gap | Status | Decision |
|---|---|---|
| Tenant-to-Organization mapping | **CLOSED — D-032** | One Tenant : one Organization, unique one-to-one foreign-key relationship. |
| Suspended visibility and masking | **CLOSED — D-033** | Exact permitted content, masking categories and blocked actions recorded. |
| Platform audit event model | **CLOSED — D-044** | One canonical append-only AuditEvent envelope for CUSTOMER, PLATFORM and SYSTEM domains. |
| RoleAssignment vs ScopeAssignment | **CLOSED — D-043** | RoleAssignment + RoleAssignmentScope; TeamLeaderAssignment and TeamMembership remain separate. |
| Control Layer entity/API contracts | **DESIGN WORK REQUIRED** | Decision direction is fixed; integrated entities, endpoints, request/response schemas and event contracts still need to be authored. |
| One canonical Prisma schema/migration workflow | **DECIDED; IMPLEMENTATION REQUIRED** | One integrated Prisma schema and one migration stream; feature owners contribute bounded migrations through reviewed PRs. |
| Exact SUSPENDED-state content | **CLOSED — D-033** | Implement only the read-only data categories and masking rules defined in D-033. |

## 3. Other approved technical decisions

Refer to D-038–D-051 for:
- Seven-day PayHere recurring trial, payment-failure grace and no-proration plan changes.
- MVP connector list and implementation waves; manual upload + daily scheduled ingestion.
- Initial quality defaults: 95% completeness, 98% validity/type, zero duplicate keys, source-specific freshness.
- Daily/weekly/monthly KPI periods; internal decimal precision and two-decimal display; absolute and percentage threshold modes.
- Rolling median + MAD anomaly method.
- OpenAI adapter and approved advisory features, including hierarchy drafts.
- React/Vite/TypeScript, NestJS modular monolith, PostgreSQL/Prisma, local development services.
- Provisional pilot workload and synthetic demo datasets.

## 4. Closure rule

A **CLOSED** policy decision does not mean its code, schema, UML or tests are complete. Every decision must be propagated to affected requirements, architecture, ERD, UML, API contracts, Prisma migrations and tests. Deferred items remain visible in this register until their own approval/evidence is recorded.
