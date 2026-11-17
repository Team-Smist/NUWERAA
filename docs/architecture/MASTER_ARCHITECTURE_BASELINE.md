# NUWERAA – Clean Rebuild Master Architecture Baseline

**Project:** AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Purpose:** Derived engineering baseline for the clean rebuild  
**Status:** Architecture consolidation for team review; not a supervisor sign-off, implementation result or runtime verification.

## 1. Governing source and scope

This document organizes implementation boundaries from the preserved `NUWERAA_Blueprint_Pack_v1.4.zip` and the uploaded audited five-member work distribution. It does not replace the source pack or close any open decision. See [Source of Truth](../source-of-truth/README.md).

The system must preserve the functional backbone:

**Organization Structure → Access Control → Organization-Owned Data Sources → Raw Data Validation → Semantic Variable Mapping → Deterministic KPI Calculation → Role-Scoped Monitoring → Alert/Acknowledgement → Root Cause/Follow-Up → AI Explanation → Human Decision → Audit.**

AI is advisory and never determines or changes KPI truth.

## 2. Target system architecture

The source baseline specifies two user-facing applications over one modular-monolith backend and one PostgreSQL database:

```text
Customer Application (customer-web) ─┐
                                     ├── REST API ── NestJS Modular Monolith
Platform Control Console ────────────┘                    │
                                                         ├── PostgreSQL (one canonical schema/migration stream)
                                                         ├── Background worker / scheduler (same codebase/domain)
                                                         ├── OpenMetadata profiling integration
                                                         ├── Approved configurable AI adapter (optional capability)
                                                         ├── PayHere server-side payment integration
                                                         ├── Configurable email / in-app notifications
                                                         └── Private evidence storage + malware scanning
```

### 2.1 Required architectural boundaries

- Customer Application and Platform Control Console have separate frontend entry points and distinct authorization guards/policies.
- Customer identities/roles are separate from platform operator identities/roles. A customer `SUPER_ADMIN` is not a `PLATFORM_SUPER_ADMIN`.
- A shared PostgreSQL database is allowed. Platform control-plane records and tenant-owned records must be distinguishable; not every platform-wide record needs `tenant_id`.
- Every tenant-owned record and query must be bound to a server-derived tenant context. Never trust a client-supplied tenant ID as an authorization boundary.
- The preferred backend is a modular monolith. The worker/scheduler may have a separate process entry point but must reuse the same domain contracts; do not introduce microservices, Kafka, Redis or a warehouse without an approved technical reason.
- Prisma is the ORM/migration tool. The final design must have one canonical schema and one agreed migration workflow; do not maintain independent competing Prisma schemas for the same database.
- OpenMetadata is used for raw-data profiling/validation; a full enterprise catalog rollout is not a mandatory onboarding dependency.
- The approved AI adapter is configurable. Feature authorization occurs before the model call; the adapter cannot grant permission or mutate business state.

## 3. Application and backend module boundaries

These are bounded implementation modules derived from source requirements, not a final file tree or a new permission decision.

### 3.1 Customer application modules

- Authentication, invitations, MFA and account recovery entry points.
- Customer users, roles, role assignments, permissions and effective scope resolution.
- Organization, dynamic OrganizationUnit hierarchy, Team, membership and transfer history.
- Organization-owned data sources, connector policy, connection tests, raw-data validation, physical-to-semantic mappings and quality results.
- KPI definitions, assignments, effective-dated targets, observations, statuses and breach detection.
- Alerts, acknowledgement, escalation, root cause, follow-up, context and evidence.
- Customer reports/exports, notifications, audit views and feature-specific AI experiences.

### 3.2 Platform Control Layer modules

- Platform operator identity, platform role assignments, invitations, MFA and recovery coordination.
- Tenant onboarding, provisioning attempts/retries, lifecycle transitions and customer-app access gating.
- Plan configuration, subscriptions, trials, payment attempts, provider notifications/webhooks and eligibility facts.
- Support tickets and controlled account/MFA recovery cases.
- Tenant deletion request/approval/retention-check orchestration.
- Platform health, incidents, worker/scheduler status, platform audit views and operational notifications.

### 3.3 Shared technical contracts

- Authenticated actor context and role/scope/permission evaluator.
- Server-derived tenant context and tenant access gate.
- Consistent API validation, error format, pagination and audit event envelope.
- Domain events for tenant lifecycle, identity/recovery, support, payment/subscription, KPI breach, alert, export and notification outcomes.
- Configurable AI adapter contract with timeout, output validation, advisory labeling and manual fallback.
- One naming, migration, environment, logging, testing and pull-request workflow.

## 4. Identity and authorization model

Authorization is **Role + Scope + Permission**. Permission verbs are `VIEW`, `CREATE`, `UPDATE`, `DELETE`, `EXPORT`, `ASSIGN`, `APPROVE`, and `ADMINISTER`. Protected reads, writes, exports, evidence retrieval and AI requests must be authorized in backend/API/query paths. UI hiding is not security. Missing explicit permission denies.

### 4.1 Customer roles

| Role | Canonical scope | Key boundaries |
|---|---|---|
| Customer Super Admin (including Co-Super Admin designation) | Organization-wide | Organization governance, Super Admin/Admin lifecycle, security policy, KPI definition/formula governance and organization-wide oversight. First account is deployment-bootstrapped once; later Co-Super Admins are invited with equal Super Admin role authority. |
| Admin | Assigned OrganizationUnits plus descendants | Invites Team Leaders and Members; manages users/Teams in assigned scope; assigns approved KPIs and permitted targets; manages permitted root-cause categories; handles transfers and scoped alerts subject to permission. Cannot create/promote Admins or Super Admins. |
| Team Leader | Exactly one active assigned Team | Team activity and member monitoring, alert acknowledgement/escalation and authorized resolution, human root-cause notes/follow-up, transfer requests. Cannot create users/Teams or change KPI definitions/formulas/targets/thresholds. |
| Member | Own or explicitly authorized information | Views permitted KPI/performance information; acknowledges permitted alerts; views root cause/follow-up; submits context/comments/evidence. Cannot self-register or self-assign role/scope/Team, manage accounts/Teams/KPI configuration/sources/transfers/audit. |

Co-Super Admin is a UI/account designation for the same customer `SUPER_ADMIN` role, not a fifth customer role. `AdminCoverageAssignment` is time-bounded augmentation for an existing Admin only; it is not impersonation or a permanent role/scope transfer.

### 4.2 Platform roles

| Platform role | Source-defined responsibility |
|---|---|
| Platform Super Admin | Platform-wide governance, tenant lifecycle, platform operator invitations, plan configuration, deletion approval and high-privilege platform administration. |
| Support Agent | Support ticket triage/assignment/update/closure and permitted recovery workflows. |
| Operations Agent | Application/database/worker/scheduler health, incident visibility and permitted operational follow-up. |

The exact Platform Role + Scope + Permission matrix is `CL-OPEN-02`; do not invent it during implementation.

## 5. Organization and tenant boundaries

### 5.1 Customer organization model

Use dynamic `Organization → OrganizationUnit(parent/child) → Team`. `OrganizationUnit` is self-referential. Prevent cycles and cross-organization parent links. Do not hard-code Branch/Division/Department. A Team belongs within an OrganizationUnit and remains organization-bound.

`RoleAssignment` is the source for role and administrative scope. `TeamLeaderAssignment` and `TeamMembership` represent operational Team relations. MVP cardinality: one active Team per Team Leader and one primary active Team per Member; preserve ended membership/transfer history.

### 5.2 Tenant lifecycle

Canonical tenant states: `PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED`. Provisioning failure/retry is a separate operational error state, not a normal lifecycle state. A tenant must not become ACTIVE until provisioning and authorization gates pass.

- ACTIVE + eligible subscription: normal role-scoped customer access.
- SUSPENDED: previously authorized data/dashboards may be read-only; sensitive fields are masked/withheld; all mutations and exports blocked.
- PENDING, PROVISIONING and DEACTIVATED: no normal active customer access.
- Subscription state is separate from tenant lifecycle state.
- Cancellation preserves paid access until the paid period ends, then the tenant becomes SUSPENDED.
- Failed payment receives a separate 7-day grace period; if unpaid at expiry, the tenant is suspended.
- Suspension/cancellation/non-payment never deletes tenant data or alters KPI truth.

The complete tenant transition/authorization matrix remains `CL-OPEN-08`. Tenant-to-Organization cardinality and exact linkage constraints must be resolved explicitly before schema migration; do not infer a one-to-one or one-to-many relationship without a recorded decision.

## 6. Canonical data and workflow domains

### 6.1 Customer identity and organization

Logical source entities include `Organization`, `OrganizationUnit`, `Team`, `User`, `RoleAssignment`, `Invitation`, `AdminCoverageAssignment`, `TeamLeaderAssignment` and `TeamMembership`. MFA credentials/recovery metadata must be represented in the physical design in line with the MFA specification. Invitations are single-use, 24-hour, token-hash-backed, rate-limited, and activate only after password setup and verified TOTP.

### 6.2 KPI truth

Keep separate `KPIDefinition`, `KPIAssignment`, `KPITarget`, `KPIObservation`, `KPIStatus` and `KPIBreach` entities. Every assignment requires explicit effective-dated/versioned target configuration; no implicit target inheritance. Formula references use semantic variables and a restricted DSL with allowlisted arithmetic and `SUM`, `AVG`, `MIN`, `MAX`, `COUNT`; never use unrestricted `eval()`.

Canonical statuses are `ON_TRACK`, `WARNING`, `CRITICAL`, `NO_DATA`, and `STALE`. `WARNING`/`CRITICAL` are not automatically `TARGET_MISSED`. Unavailable required input maps to `NO_DATA`; outdated input maps to `STALE`; formula execution failure is a processing error, not a business performance result. KPIStatus must be addressable by assignment + period and must support NO_DATA without requiring an observation.

### 6.3 Sources and semantic mapping

Data sources are organization-owned; access is granted separately by scope. Lifecycle: `DRAFT → TESTING → ACTIVE`, with `FAILED` and `DISABLED`. Only ACTIVE sources feed KPI processing. Final activation/deactivation is Super Admin-controlled. Activation requires connection success, required mappings, valid validation configuration, configured quality thresholds, acceptable quality and authorization. Map `Physical Field → Semantic Variable → KPI Formula`; one KPI can combine semantic variables from multiple sources.

### 6.4 Alerts and supporting evidence

`KPIBreach` is the detected event; `Alert` owns `OPEN → ACKNOWLEDGED → RESOLVED`. Direct OPEN-to-RESOLVED is prohibited. Member cannot resolve; Team Leader resolves within active Team, Admin in assigned scope, Super Admin organization-wide, always subject to permission. Resolution requires a reason and any required follow-up marked complete. Escalation: Team Leader immediately, Admin after 60 unacknowledged minutes, Super Admin after a further four hours; store UTC, display organization timezone.

Evidence types: PDF/PNG/JPG/CSV/TXT, max 10 MB/file; private storage, malware scan/quarantine, versioned replacement, 12-month post-resolution default retention subject to policy. Reports: PDF summaries and CSV tables; scoped and masked; up to 10,000 rows synchronous, larger exports asynchronous; links expire after 15 minutes. Export is audited.

## 7. Control Layer commercial and operational workflows

- PayHere is the selected payment provider; USD monthly/annual billing, configurable trial, payment method setup at trial start, and trial-end charge only with explicit customer consent.
- Seven-day payment failure grace period is a NUWERAA policy independent of provider retry defaults.
- Payment requests are created server-side. Provider notifications/checksum/signature are verified; payment-state source of truth is verified server notification, not browser return URL. Duplicate notifications must be idempotent.
- Live merchant eligibility and exact USD recurring/trial behavior require verification with the actual merchant account before production.
- Customer support tickets are managed in Control Console. Recovery workflow requires identity verification, approval where policy requires, a time-limited recovery action and audit. Support workflow cannot bypass identity/recovery authorization.
- Platform health covers application health, DB connectivity, worker/scheduler, errors and incidents. MVP notifications are in-app/email with up to three retries.
- Platform audit exposes authorized/masked tenant audit metadata. Customer business data is default-deny for platform operators; exceptional incident/support access must be explicit, scoped, time-limited and audited.
- Permanent tenant deletion requires Platform Super Admin approval and retention checks. Deletion is separate from suspension/deactivation and must be audited, retry-safe and retention-aware.

## 8. AI and audit boundaries

AI capabilities are dashboard summaries, KPI explanations, possible root-cause hypotheses and basic anomaly insights for human review. AI may draft an OrganizationUnit/Team hierarchy for Super Admin review only; persistence requires explicit human confirmation plus independent deterministic validation and audit. AI cannot calculate/change KPI truth, configure KPI formulas/targets, grant permissions, approve transfers/deletion, mutate alert lifecycle or autonomously resolve customer cases. Authorize before model calls, minimize context, never send credentials/raw evidence/unnecessary personal data, and treat model output as untrusted.

Every feature owner emits complete audit events for its own mutations. Member 04 owns shared event schema conventions and audit views; this does not make Member 04 the producer of facts owned by other modules.

## 9. Five-member implementation boundaries

| Member | Owns end-to-end |
|---|---|
| 01 – Identity, Access, Organization & Tenant Lifecycle | Customer identity/authentication/authorization, Organization/OrganizationUnit/Team/membership, platform operator identity, tenant onboarding/lifecycle/access gating, deletion request/approval authorization; tenant security context. |
| 02 – Data Sources, Semantic Mapping, Data Quality & Support | Connectors, connection tests, raw validation, semantic mapping, profiling/OpenMetadata integration, source lifecycle activation gate; Control Layer support ticket and recovery case workflow (but not identity/session enforcement). |
| 03 – KPI Engine, Dashboards & Subscription/Billing | Deterministic formula/KPI engine, effective-dated targets/statuses/breaches, dashboards, plans/subscriptions/trial/PayHere callbacks/reconciliation/subscription eligibility. Does not mutate tenant lifecycle state. |
| 04 – Alerts, Root Cause, Follow-up, Reports & Audit | Alert lifecycle, escalation/notification orchestration, root cause/follow-up, exports/reports, customer and platform audit views, shared audit event schema conventions. |
| 05 – Shared AI Adapter, Control Console & Operations | Shared AI adapter/provider abstraction, safe request/response orchestration/fallback, Control Console shell, health/worker/scheduler/incident operations. Does not own Members 1–4 domain tables. |

Every member owns frontend, API/backend, database migrations in their bounded domain, integration, tests, documentation and demo evidence. Shared contracts require named review and do not mean shared/unowned responsibility.

## 10. Open decisions and design gates

The source pack explicitly leaves CL-OPEN-01 through CL-OPEN-12 unresolved. See [Open Decisions](OPEN_DECISIONS_v1.4.md). In addition, Tenant-to-Organization mapping/cardinality must be recorded before physical schema design; platform audit/event contracts and the full cross-role v1.4 integration must be completed. Do not silently fill these gaps.

## 11. Implementation acceptance gates

No feature is complete based only on UI presence. Require unit, integration/API, security and end-to-end tests. Cross-cutting tests include role/scope/permission denials, cross-tenant IDOR/BOLA, tenant-context spoofing, invitation expiry/replay, TOTP/recovery, lifecycle transitions, suspended read-only/masking/export denial, PayHere signature/checksum and webhook idempotency, deletion retention/approval, audit completeness, background/export access gating and KPI truth preservation.

The initial repository scaffold is not yet a runnable application. Package manifests, versions, environment templates, Prisma schema/migrations, database runtime, CI and deployment setup remain to be added after architecture and ownership contracts are reviewed.
