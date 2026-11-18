# NUWERAA v1.4 – Finalization Decision Log

**Decision date:** 18 November 2026  
**Project:** NUWERAA – AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Status:** Team/project-owner decisions explicitly confirmed in the finalization response. This log records design decisions, not implementation or test completion.

## 1. Decision authority and source

This log records:
- The submitted `NUWERAA_v1.4_finalization_answers.json` (exported 18 November 2026 at 08:06:06 UTC).
- The explicit follow-up approval of the technical recommendations.
- The final seven decisions submitted by the project team on 18 November 2026.

The user reported that the supervisor and team had formally approved the v1.4 architecture and revised work distribution. The supporting meeting minutes or approval record were not attached to this repository; the approval status is therefore recorded as **user-reported**, not independently verified.

These decisions supplement the approved v1.2 decision groups and the v1.4 Blueprint Pack. They do not reopen or replace the 15 closed v1.2 decision groups. The original v1.4 ZIP remains unchanged.

## 2. Versioned decisions

The following identifiers continue the project decision sequence after v1.4 decisions D-020–D-031. Each entry records the accepted direction and any remaining implementation or production gate.

### D-032 — Tenant-to-Organization cardinality
**Decision: APPROVED.** MVP uses a one-to-one relationship: one Platform Tenant is linked to exactly one customer Organization, and one customer Organization is linked to exactly one Tenant. Model the association with a unique foreign-key relationship. Tenant lifecycle and Organization business structure remain separate concepts. Tenant context is resolved server-side; client-supplied tenant identifiers are never authorization evidence.

### D-033 — Suspended-tenant visibility and masking
**Decision: APPROVED.** Previously authorized customer roles retain read-only access while a Tenant is SUSPENDED. Permitted read-only content is limited to KPI values, KPI statuses, targets, trends/history and non-sensitive data-quality summaries, filtered by the user's existing role and scope.

Mask or withhold full names, email addresses, phone numbers, postal addresses, national identifiers and financial identifiers. Withhold raw source records, private evidence, connector credentials, passwords, TOTP secrets and recovery codes. Block all mutations, exports, evidence retrieval, new uploads and AI requests. Apply the same gate to API/query paths, background jobs and exports; UI hiding is not security.

### D-034 — Platform Role + Scope + Permission matrix
**Decision: APPROVED.** Enforce default-deny platform authorization with explicit action and scope checks:
- **Platform Super Admin:** platform-wide governance; manage platform operators; tenant lifecycle; plans/subscription administration; deletion approval; platform configuration and audit oversight.
- **Support Agent:** access the authorized support queue/cases; intake, triage, assign, update and close tickets; coordinate authorized recovery cases. Support Agents cannot read passwords/TOTP secrets or directly bypass Member 01's identity/recovery enforcement.
- **Operations Agent:** view authorized application/database/worker/scheduler health and incidents; acknowledge/update operational incidents; perform only allowlisted worker/scheduler retry or restart actions. Operations Agents have no default access to customer business data, raw source data, private evidence or credentials.
All platform actions must be audited. Any exceptional customer-data access must be explicit, least-privilege, time-limited and audited.

### D-035 — Retention policy and permanent-deletion execution gate
**Decision: PARTIALLY RESOLVED; REMAINDER DEFERRED.** Preserve existing defaults: evidence for 12 months after case resolution; audit retention configurable with a one-year default; backup retention 30 days. Exact retention periods for account/organization data, KPI observations, source/ingestion records, support/recovery records, financial records and operational logs, plus legal holds, backup expiry and deletion-verification procedures, remain deferred pending policy/legal review.

Until the complete retention schedule and hold/deletion-verification rules are approved, permanent tenant-data deletion execution must remain disabled. The system may implement deletion request, Platform Super Admin approval, retention-check and execution-status workflow scaffolding, but must not perform irreversible deletion based on incomplete policy.

### D-036 — Independent deletion approver
**Decision: APPROVED.** A separate independent second approver is not required for the MVP. Permanent deletion requires Platform Super Admin approval, successful retention/hold checks, an auditable execution record and the D-035 retention gate. This does not permit execution while D-035 remains incomplete.

### D-037 — Account and MFA recovery policy
**Decision: APPROVED.** Recovery actions are single-use, time-limited and audited; the recovery action expires after 30 minutes.
- Member and Team Leader: verified registered email plus an authorized recovery case.
- Admin: verified registered email plus Customer Super Admin approval.
- Customer Super Admin: independently verified organization contact plus Platform Super Admin/operator-assisted process.
- Platform Super Admin: operator-assisted recovery.
Support Agent workflow coordinates evidence/cases only; identity verification and credential/session changes remain under Member 01's identity/recovery enforcement. Never expose or store passwords, TOTP secrets or recovery codes in plaintext.

### D-038 — PayHere trial and recurring-payment model
**Decision: APPROVED.** Use a seven-day free trial. The customer must provide a payment method through the provider-controlled payment flow at trial start and explicitly consent to the post-trial recurring charge. Use the PayHere Recurring API as the selected integration direction for the fixed monthly/annual subscription model. Do not collect or store raw card numbers, CVV, bank-login credentials or equivalent payment secrets in NUWERAA. Store only the minimum provider references/tokens and consent/payment metadata required for the integration, protected by managed secrets and access controls.

The first paid recurring charge is scheduled after the seven-day trial, subject to the provider's verified live behavior. Merchant USD recurring eligibility was reported as confirmed by the team; account-specific sandbox/live verification remains a production gate.

### D-039 — Failed payment, grace period, retry, refund and chargeback policy
**Decision: APPROVED.**
- A failed trial-end or renewal payment enters the payment-failure/grace handling path.
- The NUWERAA grace period is seven days and is independent of provider defaults.
- Customer access is read-only during the grace period.
- Payment retry cadence and maximum attempts are configurable and must be aligned with verified provider behavior; do not hard-code an unverified retry schedule.
- If still unpaid at grace expiry, transition the Tenant to SUSPENDED with a payment-related suspension reason.
- Refunds and chargebacks use a manual review workflow in the MVP.
- Provider notifications/webhooks must be verified, idempotent and the authoritative source for payment-state changes; browser return URLs alone are not authoritative.

### D-040 — Plan values, plan changes and proration
**Decision: PARTIALLY RESOLVED.** Upgrade and downgrade changes take effect from the next billing period. No mid-cycle proration or automatic refund is performed in the MVP. Cancellation retains paid access through the paid period end, then triggers payment-related suspension.

Exact plan names, prices, usage/feature limits and tax treatment remain configurable/deferred until commercial values are approved. Plan and plan-version records must preserve historical subscription terms; do not hard-code unapproved commercial values.

### D-041 — Billing currency and settlement
**Decision: APPROVED.** Customer subscription charging is denominated in USD. LKR settlement/payout is acceptable to the project. USD customer charging and bank payout currency are separate concerns. Production activation remains subject to merchant-account verification and successful end-to-end payment testing.

### D-042 — Tenant lifecycle and reactivation
**Decision: APPROVED.**
- Normal lifecycle: `PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED`.
- Provisioning failure/retry is operational attempt/error metadata, not a normal Tenant lifecycle state.
- Payment-related suspension may be reversed after verified successful payment and restored subscription eligibility; the reactivation path must be auditable.
- Manual/platform-policy suspension is not automatically reversed by payment alone; it requires authorized Platform Super Admin action.
- Cancellation preserves access until the paid period ends, then causes payment-related suspension.
- `DEACTIVATED` is terminal in the MVP. It cannot be reactivated; a new Tenant must be created.
Suspension, cancellation and non-payment never delete data or alter KPI truth.

### D-043 — Customer role and scope-assignment model
**Decision: APPROVED.** Use:
- `RoleAssignment` for customer role and effective dates.
- `RoleAssignmentScope` child records for an Admin's assigned OrganizationUnit scopes, allowing multiple units and descendant-scope inheritance.
- Customer Super Admin receives organization-wide scope through the role policy, not duplicated unit-scope rows.
- `TeamLeaderAssignment` remains separate for the Team Leader's one active Team.
- `TeamMembership` remains separate for a Member's one primary active Team and preserves transfer/membership history.
Do not introduce a competing generic `ScopeAssignment` table for the same customer scope semantics. Platform operator roles/scopes remain a separate authorization domain.

### D-044 — Canonical audit-event model
**Decision: APPROVED.** Use one canonical append-only `AuditEvent` model for CUSTOMER, PLATFORM and SYSTEM actor domains. The event envelope includes actor domain/identity, nullable tenant and organization references where applicable, action, resource type/identifier, outcome, reason where required, UTC event timestamp, correlation ID and masked metadata. Platform-wide events need not have a tenant ID. Do not store passwords, tokens, TOTP/recovery secrets, raw evidence or unnecessary sensitive payloads in audit metadata.

Every feature owner emits events for its own mutations. Member 04 owns shared event conventions, audit queries and views; it does not become the producer/owner of other members' domain facts. Access to audit data and audit exports is itself authorized and audited.

### D-045 — MVP connectors and ingestion cadence
**Decision: APPROVED.** MVP connector scope includes CSV upload, Excel upload, PostgreSQL, MySQL, Microsoft SQL Server, REST API and Google Sheets. Implement in waves:
1. CSV, Excel, PostgreSQL and REST API.
2. MySQL, Microsoft SQL Server and Google Sheets.

MVP ingestion supports manual file upload plus daily scheduled ingestion for configured connectors. Hourly scheduling may be configurable in a later implementation wave. Near-real-time ingestion is deferred. Record ingestion runs, source, timestamps, counts, validation outcomes and failures. Exact production volume limits remain configurable.

### D-046 — Data-quality gates and freshness
**Decision: APPROVED AS INITIAL CONFIGURABLE DEFAULTS.**
- Completeness minimum: 95%.
- Validity/type minimum: 98%.
- Duplicate primary/business keys: zero tolerated for activation unless a documented source-specific policy explicitly defines otherwise.
- Freshness: source-specific configurable threshold.
- Range validity: Admin-configured rule within Super Admin-governed policy.
Super Admin sets minimum quality policy; Admin configures within those bounds. Thresholds are configuration values, not hard-coded assumptions across all connectors. Only ACTIVE sources feed KPI processing.

### D-047 — KPI formula precision and target-threshold configuration
**Decision: APPROVED.**
- Support daily, weekly and monthly KPI periods.
- Formula division-by-zero and invalid formula execution are processing errors, not performance statuses.
- Preserve decimal precision internally using decimal arithmetic; proposed database numeric representation is `NUMERIC(20,6)`. Default display precision is two decimal places.
- Target configuration uses explicit effective dates/versioning and supports both absolute and percentage threshold modes. Store the selected mode explicitly; do not mix the units.
- Target model includes comparison operator, direction (higher-is-better/lower-is-better/closer-to-target as applicable), warning and critical thresholds, inclusive/exclusive comparison behavior and effective dates.
Existing KPI truth/status invariants remain unchanged.

### D-048 — Basic anomaly-detection method
**Decision: APPROVED FOR MVP.** Use rolling median + Median Absolute Deviation for numerical KPI time series, with at least 20 prior observations and a modified Z-score threshold of 3.5. Exclude the current observation from its own reference window. If there is insufficient history or the MAD is zero/undefined, return no anomaly verdict. Anomaly results are advisory only and cannot change KPI status, target, breach or alert state.

### D-049 — AI provider and MVP capabilities
**Decision: APPROVED.** Use OpenAI through the shared configurable AI adapter. MVP features include dashboard summaries, KPI explanations, possible root-cause hypotheses, anomaly explanations and AI-generated OrganizationUnit/Team hierarchy drafts. Hierarchy drafts are shown to the Customer Super Admin for review only; saving requires explicit human confirmation, deterministic validation and audit. AI remains advisory and cannot alter KPI truth, grant permissions, approve transfers/deletion or autonomously resolve alerts/cases.

### D-050 — Development stack and environment
**Decision: APPROVED FOR THE DEVELOPMENT BASELINE.**
- Frontends: React + Vite + TypeScript, with separate `customer-web` and `control-console` applications.
- Backend: NestJS modular monolith with REST API.
- Database/ORM: one PostgreSQL database, one canonical Prisma schema and one migration stream.
- Background worker/scheduler shares backend domain contracts.
- Local development first; hosting/production provider selection is deferred.
- Development support services: PostgreSQL, OpenMetadata integration, Mailpit for local email testing, MinIO for private object storage tests and ClamAV for malware scanning tests. OpenAI is accessed through an adapter with environment-managed credentials.
- Use local environment files that are never committed; production secrets require a managed secret solution.
- Initial observability uses structured logs and health/readiness endpoints; production monitoring targets and runbook remain deferred.
All five developers reported the required development tools are available.

### D-051 — Provisional workload and demonstration datasets
**Decision: APPROVED AS PLANNING ASSUMPTIONS, NOT CAPACITY GUARANTEES.** Initial small-pilot sizing assumptions: 5 organizations; up to 50 users per organization; 5 data sources per organization; 20 KPI assignments per organization; 50,000 ingested records per organization per day; 20 concurrent users. Validate through performance tests; do not advertise these as proven capacity.

Prepare synthetic CSV/Excel datasets for eight domains: Retail & Supermarket, Manufacturing, Healthcare, Banking & Finance, Logistics & Supply Chain, Hospitality & Tourism, Education, and IT & Software Services. Use Retail & Supermarket as the primary end-to-end demonstration domain. Provide approximately 3–5 KPIs per domain with sample dates, values, identifiers, targets and thresholds. Use synthetic data only, especially for healthcare.

### D-052 — Formal review status
**Decision: USER-REPORTED APPROVAL.** The project team explicitly reported that the supervisor and team formally approved the v1.4 architecture and revised five-member work distribution. No meeting minutes, approval email or signed record was attached to the repository. The documentation may record the reported approval with this provenance, but must not claim independently verified evidence.

## 3. Remaining deferred items and release gates

The following are intentionally not treated as blockers to starting the development baseline:
- Exact retention schedules/legal holds/deletion verification for all data categories (D-035).
- Exact plan names, prices, feature/usage limits and tax treatment (D-040).
- Production hosting, production email provider, managed secrets, production monitoring and deployment runbook (D-050).
- Live PayHere account-specific behavior and production charge/reconciliation test (D-038–D-041).
- PlantUML compilation/rendering and visual inspection; application runtime, API/security, payment and end-to-end test evidence (CL-OPEN-12).

No irreversible tenant deletion may run while D-035 is deferred. Payment and production gates may be developed behind adapters/configuration and must be passed before production activation.

## 4. Implementation consequences

- Produce one integrated logical Master ERD covering Customer Application and Control Layer, then derive role-oriented views from it.
- Create one canonical Prisma schema and migration stream before parallel domain implementation; do not revive the old 46-model draft as the baseline.
- Preserve the v1.4 Blueprint Pack ZIP byte-for-byte. Edit extracted working copies and add new versioned UML diagrams rather than editing the archive.
- Keep customer and platform identity/authorization domains separate.
- Record every mutation with the shared AuditEvent envelope and enforce tenant context server-side.
- Start implementation from current `main`, with one feature branch per member and all changes through pull requests.

## 5. Traceability and change control

For each decision, update affected ERD/UML requirements, API contracts, Prisma schema/migrations, tests and implementation notes. A decision is not implementation evidence. Changes after this freeze require a new versioned decision entry with date, rationale, owner, affected artifacts and migration/test impact.
