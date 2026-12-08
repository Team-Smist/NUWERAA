# NUWERAA v1.5 – Consolidated Finalization Decision Log

**Decision date:** 18 November 2026  
**Project:** NUWERAA – AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Package status:** Consolidated project-reference and engineering-decision snapshot. Not a software release or implementation-completion claim.


> **v1.6 / v1.6.1 status interpretation notice:** The D-032–D-052 decision statements in this document remain the governing policy record and are carried forward unchanged. Any repository/implementation status statements later in this v1.5 snapshot (including “still to create” lists) are historical. For live implementation status, verify the latest GitHub `main`, merged PRs, relevant Issues and CI/test evidence. `00_START_HERE/CURRENT_PROJECT_STATE.md` and `04_CURRENT_IMPLEMENTATION/GITHUB_MAIN_BASELINE.md` are package-time snapshots pinned to `75b686815e742a65d5e516df9c5057ab2fa557bf`; they are not live status services. This notice changes status interpretation only and does not reopen or alter a project decision.

## 1. Authority and precedence

This record consolidates the submitted finalization answers, the explicit approval of the assistant's technical recommendations, and the final seven decisions supplied on 18 November 2026. The project team reported that the supervisor and team formally approved the consolidated v1.4 architecture and revised five-member work distribution. No meeting minutes, approval email or signed record was attached to this package; that status is therefore **user-reported**, not independently verified.

These decisions supplement the approved v1.2 decision groups and v1.3/v1.4 source material. They do not reopen or replace the 15 closed v1.2 decision groups. The original v1.2/v1.3/v1.4 source materials are preserved unchanged in the source archives.

## 2. Approved and deferred decisions D-032–D-052

### D-032 — Tenant-to-Organization cardinality
**APPROVED.** MVP uses one Platform Tenant to one customer Organization (1:1). Enforce uniqueness in the relational model. Tenant lifecycle and Organization business structure remain separate. Tenant context is resolved server-side; client-supplied tenant IDs are never authorization evidence.

### D-033 — Suspended-tenant visibility and masking
**APPROVED.** Previously authorized customer roles retain read-only access while a Tenant is SUSPENDED, limited to KPI values, KPI statuses, targets, trends/history and non-sensitive data-quality summaries, filtered by existing role and scope. Mask/withhold full names, email, phone, postal address, national identifiers and financial identifiers. Withhold raw source records, private evidence, connector credentials, passwords, TOTP secrets and recovery codes. Block mutations, exports, evidence retrieval, uploads and AI requests. Enforce on API/query paths, serializers, background jobs and exports, not only in the UI.

### D-034 — Platform Role + Scope + Permission matrix
**APPROVED.** Enforce least-privilege, default-deny platform authorization. Platform Super Admin has platform-wide governance, operator management, tenant lifecycle, plan/subscription administration, deletion approval and audit oversight. Support Agent handles authorized support queues/cases (intake, triage, assignment, updates, closure) and coordinates authorized recovery only; cannot read credentials or bypass Member 01 identity enforcement. Operations Agent views authorized app/database/worker/scheduler health and incidents, acknowledges/updates incidents, and can perform allowlisted worker/scheduler retry/restart actions only. Operations Agent has no default access to customer business data, raw records, private evidence or credentials. All platform actions are audited; exceptional customer-data access must be explicit, least-privilege, time-limited and audited.

### D-035 — Retention policy and permanent-deletion execution gate
**PARTIALLY RESOLVED; REMAINDER DEFERRED.** Preserve current defaults: evidence 12 months after case resolution; audit retention configurable with a one-year default; backups retained 30 days. Exact schedules for account/organization data, KPI observations, source/ingestion records, support/recovery records, financial records and operational logs, plus legal holds, backup expiry and deletion verification remain deferred pending policy/legal review. Until the complete policy is approved, irreversible tenant-data deletion execution is disabled. Request, approval, retention-check and execution-status workflow scaffolding may be implemented; no irreversible deletion may run.

### D-036 — Independent deletion approver
**APPROVED.** No independent second approver is required for MVP. Permanent deletion requires Platform Super Admin approval, successful retention/hold checks and an auditable execution record, subject to D-035. This does not permit execution while D-035 is incomplete.

### D-037 — Account and MFA recovery
**APPROVED.** Recovery actions are single-use, time-limited and audited; expiry is 30 minutes. Member/Team Leader: verified registered email plus authorized recovery case. Admin: verified registered email plus Customer Super Admin approval. Customer Super Admin: independently verified organization contact plus Platform Super Admin/operator-assisted process. Platform Super Admin: operator-assisted recovery. Support Agent coordinates cases only; identity verification and credential/session changes remain with Member 01 enforcement. Never store passwords, TOTP secrets or recovery codes in plaintext.

### D-038 — PayHere trial and recurring-payment model
**APPROVED.** Seven-day free trial. At trial start, customer supplies a payment method through a provider-controlled flow and explicitly consents to the post-trial recurring charge. PayHere Recurring API is the selected integration direction for fixed monthly/annual subscriptions. NUWERAA must not collect/store raw card numbers, CVV, bank-login credentials or equivalent payment secrets. Store only minimum provider references and consent/payment metadata. First paid charge is scheduled after the seven-day trial subject to verified live behavior. Team reports merchant/USD recurring eligibility confirmed; account-specific sandbox/live verification remains a production gate.

### D-039 — Failed payment, grace, retry, refunds and chargebacks
**APPROVED.** Failed trial-end/renewal payment enters payment-failure handling. NUWERAA grace period is seven days, independent of provider defaults, with read-only access. Retry cadence and maximum attempts are configurable and must align with verified provider behavior; do not hard-code unverified dates. If unpaid at grace expiry, Tenant becomes SUSPENDED with payment-related reason. Refunds and chargebacks use manual review in MVP. Verified provider webhooks/notifications are authoritative for payment-state transitions; verify signatures/checksums and process idempotently. Browser return URLs alone are not authoritative.

### D-040 — Plan values, plan changes and proration
**PARTIALLY RESOLVED.** Upgrade/downgrade takes effect from the next billing period; no mid-cycle proration or automatic refund in MVP. Cancellation retains paid access through paid-period end, then causes payment-related suspension. Exact plan names, prices, usage/feature limits and tax treatment remain configurable/deferred; never invent commercial values. Preserve historical plan/subscription terms.

### D-041 — Billing currency and settlement
**APPROVED.** Customer subscription charges are denominated in USD; LKR settlement/payout is acceptable. Charging currency and payout currency are separate concerns. Production activation requires merchant-account verification and end-to-end payment tests.

### D-042 — Tenant lifecycle and reactivation
**APPROVED.** Normal states: `PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED`. Provisioning failure/retry is separate attempt/error metadata, not a lifecycle state. Payment-related suspension can be reversed after verified successful payment and restored subscription eligibility; the transition must be audited. Manual/platform-policy suspension is not automatically reversed by payment; Platform Super Admin action is required. Cancellation preserves access to paid-period end, then causes payment-related suspension. `DEACTIVATED` is terminal and cannot be reactivated in MVP; create a new Tenant. Suspension/cancellation/non-payment never deletes data or changes KPI truth.

### D-043 — Customer role and scope-assignment model
**APPROVED.** Use `RoleAssignment` for customer role and effective dates; `RoleAssignmentScope` child records for Admin OrganizationUnit scopes with descendant inheritance. Customer Super Admin has organization-wide scope through policy, not duplicate unit rows. Keep `TeamLeaderAssignment` separate (one active Team per Team Leader) and `TeamMembership` separate (one primary active Team per Member, preserve transfer history). Do not create a competing generic `ScopeAssignment` for the same customer-scope semantics. Platform role/scope assignments remain separate.

### D-044 — Canonical audit-event model
**APPROVED.** One canonical append-only `AuditEvent` supports actor domains CUSTOMER, PLATFORM and SYSTEM. Envelope: actor domain/identity, nullable tenant/organization references, action, resource type/ID, outcome, reason where required, UTC timestamp, correlation ID and masked metadata. Platform-wide events need not carry tenant ID. Never log passwords, tokens, TOTP/recovery secrets, raw evidence or unnecessary sensitive payloads. Each feature owner emits its own mutation events; Member 04 owns shared event conventions, audit queries and views. Audit reads/exports are themselves authorized and audited.

### D-045 — MVP connectors and ingestion cadence
**APPROVED.** MVP connectors: CSV upload, Excel upload, PostgreSQL, MySQL, Microsoft SQL Server, REST API and Google Sheets. Wave 1: CSV, Excel, PostgreSQL, REST API. Wave 2: MySQL, SQL Server, Google Sheets. MVP ingestion: manual upload plus daily scheduled ingestion. Hourly scheduling may be added in a later wave; near-real-time is deferred. Record runs, source, timestamps, counts, validation outcomes and failures. Exact production volume limits remain configurable.

### D-046 — Data-quality gates and freshness
**APPROVED AS INITIAL CONFIGURABLE DEFAULTS.** Completeness minimum 95%; validity/type minimum 98%; duplicate primary/business keys zero tolerated for activation unless a documented source-specific policy permits otherwise; freshness source-specific and configurable; range rules Admin-configured within Super Admin-governed policy. Super Admin defines minimum policy; Admin configures within those bounds. Only ACTIVE sources feed KPI processing.

### D-047 — KPI formula precision and target/threshold configuration
**APPROVED.** Support daily, weekly and monthly periods. Division-by-zero and invalid formula execution are processing errors, not performance statuses. Use decimal arithmetic; proposed storage precision `NUMERIC(20,6)`, default display 2 decimal places. Target configuration is effective-dated/versioned and supports explicit `ABSOLUTE` or `PERCENTAGE` threshold mode. Include comparison operator, direction, warning/critical thresholds, inclusive/exclusive behavior and effective dates. Preserve existing KPI status invariants.

### D-048 — Basic anomaly detection
**APPROVED FOR MVP.** Rolling median + Median Absolute Deviation for numerical time series, at least 20 prior observations, modified Z-score threshold 3.5, excluding the current observation from its reference window. Insufficient history or zero/undefined MAD returns no anomaly verdict. Anomaly results are advisory only and never change KPI status, target, breach or alert state.

### D-049 — AI provider and capabilities
**APPROVED.** OpenAI through shared configurable adapter. MVP: dashboard summaries, KPI explanations, possible root-cause hypotheses, anomaly explanations, and OrganizationUnit/Team hierarchy drafts. Hierarchy drafts are for Customer Super Admin review only; persistence requires explicit human confirmation, deterministic validation and audit. AI cannot alter KPI truth, grant permissions, configure KPI formulas/targets, approve transfers/deletion or autonomously resolve cases/alerts. Authorize before model calls, minimize context, treat model output as untrusted and provide fallback.

### D-050 — Development stack and environment
**APPROVED FOR DEVELOPMENT BASELINE.** Separate React + Vite + TypeScript `customer-web` and `control-console`; NestJS modular-monolith REST API; PostgreSQL; one canonical Prisma schema and migration stream; background worker/scheduler sharing domain contracts. Local development first. Local/test services: PostgreSQL, OpenMetadata integration, Mailpit, MinIO, ClamAV; OpenAI through adapter using environment-managed credentials. Never commit local environment files/secrets. Production hosting, email, managed secrets, monitoring and runbook deferred. All five developers reported required tools available.

### D-051 — Workload assumptions and synthetic demo datasets
**APPROVED AS PLANNING ASSUMPTIONS, NOT CAPACITY GUARANTEES.** Initial pilot sizing: 5 organizations; up to 50 users per organization; 5 data sources per organization; 20 KPI assignments per organization; 50,000 records per organization per day; 20 concurrent users. Validate by performance tests. Prepare synthetic CSV/Excel datasets for Retail & Supermarket, Manufacturing, Healthcare, Banking & Finance, Logistics & Supply Chain, Hospitality & Tourism, Education, and IT & Software Services. Retail & Supermarket is the primary end-to-end domain. Target 3–5 KPIs per domain. Healthcare data must be synthetic.

### D-052 — Formal review status
**USER-REPORTED APPROVAL.** Team explicitly reported formal supervisor/team approval for the v1.4 architecture and revised five-member work distribution. Supporting meeting minutes, approval email or signed record were not attached to this package; preserve provenance as user-reported until such evidence is supplied.

## 3. Deferred items and production/release gates

- D-035: full retention schedules, legal holds, backup expiry and deletion verification remain deferred; irreversible deletion disabled.
- D-040: exact commercial plan names/prices/limits/tax treatment remain deferred/configurable.
- D-050: production hosting, production email, managed secrets, monitoring targets and deployment/restore runbook remain deferred.
- D-038–D-041: live PayHere merchant-specific trial, recurring charge, settlement, notification and reconciliation behavior must be verified before production activation.
- CL-OPEN-12: PlantUML compile/render/visual review and runtime security/payment/E2E tests remain gates.

## 4. Implementation consequences

Produce one integrated customer/platform Master ERD; derive role-specific views from it. Use one canonical Prisma schema and migration stream; do not revive the uploaded 46-model draft as the baseline. Preserve the original v1.4 ZIP unchanged. Add new versioned UML diagrams rather than editing archived originals. Keep customer and platform identity boundaries separate. Enforce tenant context server-side. Use pull requests and reviewed migrations. A decision record is not proof of implementation or test completion.
