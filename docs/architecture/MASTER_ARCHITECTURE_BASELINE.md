# NUWERAA – Clean Rebuild Master Architecture Baseline

**Project:** AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Purpose:** Derived engineering baseline for the clean rebuild  
**Status:** Team-approved v1.4 engineering decision baseline incorporating finalization decisions D-032–D-052 dated 18 November 2026. Supervisor/team formal approval is user-reported; supporting minutes were not attached to the repository. This document is not an implementation result or runtime verification.

## 1. Governing source and scope

This document organizes implementation boundaries from the preserved `NUWERAA_Blueprint_Pack_v1.4.zip`, the audited five-member work distribution and the finalization decision log D-032–D-052. It supplements but does not modify the archived source pack. Current decision status is maintained in [Open Decision Register](OPEN_DECISIONS_v1.4.md). See [Source of Truth](../source-of-truth/README.md).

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

The approved Platform Role + Scope + Permission matrix is recorded in [Decision Log D-034](DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md#d-034--platform-role--scope--permission-matrix):
- **Platform Super Admin:** platform-wide governance, platform operator management, tenant lifecycle, plans/subscriptions, deletion approval and platform audit oversight.
- **Support Agent:** authorized support queue/cases; intake, triage, assignment, update and closure; recovery coordination only. Cannot expose credentials or bypass Member 01 identity enforcement.
- **Operations Agent:** authorized app/database/worker/scheduler health and incidents; acknowledge/update incidents and execute allowlisted worker/scheduler retry/restart actions. No default access to customer business data, raw records, evidence or credentials.
All permissions are default-deny, scope-checked and audited.

## 5. Organization and tenant boundaries

### 5.1 Customer organization model

Use dynamic `Organization → OrganizationUnit(parent/child) → Team`. `OrganizationUnit` is self-referential. Prevent cycles and cross-organization parent links. Do not hard-code Branch/Division/Department. A Team belongs within an OrganizationUnit and remains organization-bound. D-032 fixes MVP cardinality at one Tenant to one Organization; enforce the association with a unique foreign key while keeping Tenant lifecycle separate from Organization business structure.

`RoleAssignment` records a customer's role and effective dates. `RoleAssignmentScope` child records hold an Admin's assigned OrganizationUnit scopes, with descendant inheritance. Customer Super Admin has organization-wide scope through policy rather than duplicate scope rows. `TeamLeaderAssignment` separately enforces one active Team per Team Leader; `TeamMembership` separately enforces one primary active Team per Member and preserves ended membership/transfer history. Do not add a competing generic `ScopeAssignment` model for the same customer-scope semantics.

### 5.2 Tenant lifecycle

Canonical tenant states: `PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED`. Provisioning failure/retry is a separate operational error state, not a normal lifecycle state. A tenant must not become ACTIVE until provisioning and authorization gates pass.

- ACTIVE + eligible subscription: normal role-scoped customer access.
- SUSPENDED: previously authorized data/dashboards may be read-only; sensitive fields are masked/withheld; all mutations and exports blocked.
- PENDING, PROVISIONING and DEACTIVATED: no normal active customer access.
- Subscription state is separate from tenant lifecycle state.
- Cancellation preserves paid access until the paid period ends, then the tenant becomes SUSPENDED.
- Failed payment receives a separate 7-day grace period; if unpaid at expiry, the tenant is suspended.
- Suspension/cancellation/non-payment never deletes tenant data or alters KPI truth.

The tenant transition/authorization matrix is resolved by D-042. Payment-related suspension can be reversed after verified payment and restored eligibility; manual/platform-policy suspension requires an authorized Platform Super Admin action; `DEACTIVATED` is terminal and cannot be reactivated. Provisioning failure/retry remains separate attempt/error metadata. Tenant-to-Organization one-to-one cardinality is fixed by D-032 and must be enforced in the relational schema.

### 5.3 Suspended-tenant visibility and masking

D-033 permits previously authorized roles to read only KPI values, KPI statuses, targets, trends/history and non-sensitive quality summaries, always under their existing role/scope. Mask full names, email, phone, postal address, national identifiers and financial identifiers. Withhold raw source records, private evidence, connector credentials, passwords, TOTP secrets and recovery codes. Block mutations, exports, evidence retrieval, uploads and AI requests. Enforce this in API/query serializers, background jobs and export paths, not only in the UI.

## 6. Canonical data and workflow domains

### 6.1 Customer identity and organization

Logical source entities include `Tenant`, `Organization`, `OrganizationUnit`, `Team`, `User`, `RoleAssignment`, `RoleAssignmentScope`, `Invitation`, `AdminCoverageAssignment`, `TeamLeaderAssignment` and `TeamMembership`. `Tenant` has a unique one-to-one association to `Organization`. Platform operator identities/role assignments remain separate from customer identities/roles. Add the shared `AuditEvent` entity for CUSTOMER, PLATFORM and SYSTEM event domains. MFA credentials/recovery metadata must be represented in the physical design in line with the MFA specification. Invitations are single-use, 24-hour, token-hash-backed, rate-limited, and activate only after password setup and verified TOTP.

### 6.2 KPI truth

Keep separate `KPIDefinition`, `KPIAssignment`, `KPITarget`, `KPIObservation`, `KPIStatus` and `KPIBreach` entities. Every assignment requires explicit effective-dated/versioned target configuration; no implicit target inheritance. Formula references use semantic variables and a restricted DSL with allowlisted arithmetic and `SUM`, `AVG`, `MIN`, `MAX`, `COUNT`; never use unrestricted `eval()`.

Canonical statuses are `ON_TRACK`, `WARNING`, `CRITICAL`, `NO_DATA`, and `STALE`. `WARNING`/`CRITICAL` are not automatically `TARGET_MISSED`. Unavailable required input maps to `NO_DATA`; outdated input maps to `STALE`; formula execution failure is a processing error, not a business performance result. KPIStatus must be addressable by assignment + period and must support NO_DATA without requiring an observation. D-047 sets daily/weekly/monthly periods, internal decimal precision using decimal arithmetic (proposed `NUMERIC(20,6)`) and two-decimal default display. Target configuration supports an explicit absolute or percentage threshold mode, comparison operator, direction, warning/critical thresholds, inclusive/exclusive semantics and effective-dated versioning. D-048 selects rolling median + MAD for numerical anomaly detection (at least 20 prior observations; modified Z-score threshold 3.5; exclude the current observation from the reference window). Anomaly results remain advisory and never alter KPI truth.

### 6.3 Sources and semantic mapping

Data sources are organization-owned; access is granted separately by scope. Lifecycle: `DRAFT → TESTING → ACTIVE`, with `FAILED` and `DISABLED`. Only ACTIVE sources feed KPI processing. Final activation/deactivation is Super Admin-controlled. Activation requires connection success, required mappings, valid validation configuration, configured quality thresholds, acceptable quality and authorization. Map `Physical Field → Semantic Variable → KPI Formula`; one KPI can combine semantic variables from multiple sources. D-045 includes CSV, Excel, PostgreSQL, MySQL, Microsoft SQL Server, REST API and Google Sheets; first implementation wave is CSV/Excel/PostgreSQL/REST, followed by MySQL/SQL Server/Google Sheets. MVP ingestion is manual upload plus daily scheduled ingestion; hourly scheduling may follow, near-real-time is deferred. D-046 initial configurable quality defaults are 95% completeness, 98% validity/type, zero duplicate primary/business keys, source-specific freshness, and Admin-configured range rules within Super Admin policy.

### 6.4 Alerts and supporting evidence

`KPIBreach` is the detected event; `Alert` owns `OPEN → ACKNOWLEDGED → RESOLVED`. Direct OPEN-to-RESOLVED is prohibited. Member cannot resolve; Team Leader resolves within active Team, Admin in assigned scope, Super Admin organization-wide, always subject to permission. Resolution requires a reason and any required follow-up marked complete. Escalation: Team Leader immediately, Admin after 60 unacknowledged minutes, Super Admin after a further four hours; store UTC, display organization timezone.

Evidence types: PDF/PNG/JPG/CSV/TXT, max 10 MB/file; private storage, malware scan/quarantine, versioned replacement, 12-month post-resolution default retention subject to policy. Reports: PDF summaries and CSV tables; scoped and masked; up to 10,000 rows synchronous, larger exports asynchronous; links expire after 15 minutes. Export is audited.

## 7. Control Layer commercial and operational workflows

- PayHere is the selected provider. D-038 fixes a seven-day trial, payment-method setup through the provider-controlled flow at trial start, and explicit consent to the post-trial recurring charge. The approved integration direction is PayHere Recurring API for monthly/annual USD subscriptions. NUWERAA must not collect/store raw card numbers, CVV, bank-login credentials or equivalent payment secrets.
- D-039 fixes a seven-day read-only grace period after failed trial-end/renewal payment; retry cadence/max attempts are configurable and must match verified provider behavior; refunds and chargebacks use manual review in MVP.
- D-040 fixes upgrade/downgrade at the next billing period with no proration; cancellation preserves paid access to period end. Exact plan names, prices, feature/usage limits and tax policy remain deferred/configurable.
- D-041 accepts LKR payout/settlement while customer subscription charges are denominated in USD.
- Payment requests are server-side. Provider notifications/checksum/signature are verified; verified server notification is authoritative, not browser return URL. Duplicate notifications are idempotent.
- The team reports merchant, sandbox and USD recurring eligibility confirmed. Account-specific payment/trial/reconciliation verification remains a production gate.
- Customer support tickets are managed in Control Console. D-037 sets role-based recovery evidence/approval, single-use recovery actions and a 30-minute expiry. Support Agent coordinates cases but cannot directly change credentials, bypass identity verification or expose authentication secrets.
- Platform health covers application health, DB connectivity, worker/scheduler, errors and incidents. MVP notifications are in-app/email with up to three retries.
- Platform audit exposes authorized/masked tenant audit metadata. Customer business data is default-deny for platform operators; exceptional incident/support access must be explicit, scoped, time-limited and audited. Platform role capabilities are bounded by D-034.
- Permanent tenant deletion requires Platform Super Admin approval and retention checks. No independent second approver is required for MVP. Evidence retention remains 12 months after case resolution; audit retention is configurable with a one-year default; backups are retained for 30 days. Other data-category retention periods, legal holds and deletion-verification policy are deferred; therefore irreversible deletion execution remains disabled until D-035 is completed. Deletion is separate from suspension/deactivation and must be audited, retry-safe and retention-aware.
- D-042: payment-related suspension may be reversed only after verified payment and restored eligibility; manual suspension requires authorized Platform Super Admin action; DEACTIVATED is terminal.

## 8. AI and audit boundaries

D-049 selects OpenAI through the shared configurable adapter. MVP AI includes dashboard summaries, KPI explanations, possible root-cause hypotheses, anomaly explanations and OrganizationUnit/Team hierarchy drafts. Hierarchy drafts are for Customer Super Admin review only; persistence requires explicit human confirmation, independent deterministic validation and audit. Authorize every AI request before the model call, pass only minimum necessary and scope-authorized context, treat model output as untrusted, and retain a manual fallback. AI remains advisory and cannot change KPI truth, grant permissions, configure formulas/targets, approve transfers/deletion or autonomously resolve alerts/cases.

### 8.1 Canonical audit event

D-044 selects one canonical append-only `AuditEvent` model for CUSTOMER, PLATFORM and SYSTEM actor domains. The envelope includes actor domain/identity, nullable tenant/organization references, action, resource type/identifier, outcome, reason where required, UTC timestamp, correlation ID and masked metadata. Platform-wide events need not carry a tenant ID. Never put passwords, tokens, TOTP/recovery secrets, raw evidence or unnecessary sensitive payloads into audit metadata. Every feature owner emits its own domain mutation events; Member 04 owns shared conventions, queries and views. Audit reads/exports are themselves authorized and audited.

## 9. Five-member implementation boundaries

| Member | Owns end-to-end |
|---|---|
| 01 – Identity, Access, Organization & Tenant Lifecycle | Customer identity/authentication/authorization, Organization/OrganizationUnit/Team/membership, platform operator identity, tenant onboarding/lifecycle/access gating, deletion request/approval authorization; tenant security context. |
| 02 – Data Sources, Semantic Mapping, Data Quality & Support | Connectors, connection tests, raw validation, semantic mapping, profiling/OpenMetadata integration, source lifecycle activation gate; Control Layer support ticket and recovery case workflow (but not identity/session enforcement). |
| 03 – KPI Engine, Dashboards & Subscription/Billing | Deterministic formula/KPI engine, effective-dated targets/statuses/breaches, dashboards, plans/subscriptions/trial/PayHere callbacks/reconciliation/subscription eligibility. Does not mutate tenant lifecycle state. |
| 04 – Alerts, Root Cause, Follow-up, Reports & Audit | Alert lifecycle, escalation/notification orchestration, root cause/follow-up, exports/reports, customer and platform audit views, shared audit event schema conventions. |
| 05 – Shared AI Adapter, Control Console & Operations | Shared AI adapter/provider abstraction, safe request/response orchestration/fallback, Control Console shell, health/worker/scheduler/incident operations. Does not own Members 1–4 domain tables. |

Every member owns frontend, API/backend, database migrations in their bounded domain, integration, tests, documentation and demo evidence. Shared contracts require named review and do not mean shared/unowned responsibility.

## 10. Development baseline and deferred production configuration

D-050 selects React + Vite + TypeScript for separate `customer-web` and `control-console` frontends, NestJS modular-monolith REST API, PostgreSQL, one Prisma schema/migration stream and a worker/scheduler sharing domain contracts. Local development first. Use PostgreSQL, OpenMetadata integration, Mailpit, MinIO and ClamAV in the local development/test stack; use an OpenAI adapter with environment-managed credentials. Never commit local environment files/secrets. Hosting, production email, managed secrets, monitoring targets and deployment runbook remain deferred.

All five developers reported the required tools are available. Initial pilot sizing assumptions (not capacity guarantees): 5 organizations, 50 users/organization, 5 sources/organization, 20 KPI assignments/organization, 50,000 records/organization/day and 20 concurrent users. Validate with performance tests.

Use synthetic demo data for Retail & Supermarket as the primary end-to-end domain and for Manufacturing, Healthcare, Banking & Finance, Logistics & Supply Chain, Hospitality & Tourism, Education and IT & Software Services. Target 3–5 sample KPIs per domain.

## 11. Open decisions and design gates

See [Open Decision Register](OPEN_DECISIONS_v1.4.md) and [Finalization Decision Log](DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md). CL-OPEN-01, 02, 04, 05, 08 are resolved as policy decisions. CL-OPEN-06 is resolved as a project decision but retains a production verification gate. CL-OPEN-07 is resolved for MVP policy subject to provider retry verification. CL-OPEN-11 is user-reported approval; evidence has not been stored. CL-OPEN-12 remains a UML/runtime QA gate. CL-OPEN-03, 09 and 10 remain partially resolved/deferred as shown in the register.

The v1.5 Canonical Master ERD and an initial ERD-derived Prisma schema now exist in the repository. The ERD static report records 81 entities and 156 relationship pairs; the Prisma schema contains 81 models and 180 FK relation definitions. The detailed cross-layer API contracts, complete RTM, detailed Control Layer workflow UML, PostgreSQL migration/replay and application implementation/testing remain incomplete. The presence of a logical ERD or initial Prisma draft is not evidence that database or application behavior is implemented.

## 12. Implementation acceptance gates

No feature is complete based only on UI presence. Require unit, integration/API, security and end-to-end tests. Cross-cutting tests include role/scope/permission denials, cross-tenant IDOR/BOLA, tenant-context spoofing, invitation expiry/replay, TOTP/recovery, lifecycle transitions, suspended read-only/masking/export denial, PayHere signature/checksum and webhook idempotency, deletion retention/approval, audit completeness, background/export access gating and KPI truth preservation.

The initial repository scaffold is not yet a runnable application. Package manifests, versions, environment templates, Prisma schema/migrations, database runtime, CI and deployment setup remain to be added after architecture and ownership contracts are reviewed.


## 13. Implementation status snapshot — 19 November 2026

- Main baseline: commit 11a6860; PR #22 is merged.
- Prisma CLI format, validate and generate passed in a contributor-reported local environment with Prisma 7.10.1 on 19 November 2026. This has not been verified through CI.
- PostgreSQL initial migration generation/replay and database-side ownership-chain tests remain outstanding.
- The repository's app/API/shared/test directories are still README placeholders; no end-to-end runnable product is present.
- Full Phase 4 parallel domain implementation remains gated by Phase 2 database/shared-infrastructure exit criteria and Phase 3 security/tenancy acceptance criteria. Bounded preparation work may proceed in parallel as described in the implementation-readiness report.

See [Implementation Readiness and Parallelization](IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md) for the current member-by-member work boundaries and release gates.
