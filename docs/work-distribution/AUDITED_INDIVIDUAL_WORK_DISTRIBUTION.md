# NUWERAA – Audited Individual Full-Stack Work Distribution

**Project:** NUWERAA – AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Coverage:** Five-member team | Customer Application + Control Layer + Shared AI

**Source:** Uploaded `NUWERAA_v1.4_Audited_Individual_Work_Distribution.docx`, based on the NUWERAA Blueprint Pack v1.4 and the uploaded earlier full-stack distribution.

**Status:** Revised allocation proposed from the source audit. This document is not supervisor approval and does not claim that any feature has been implemented or tested.

## 1. Audit conclusion and allocation principles

The original distribution was directionally sound for the four-role Customer Application, but was not fully aligned with v1.4. The audited distribution adds explicit ownership for the mandatory Control Layer, separate platform-side roles, tenant lifecycle/access gating, deletion and retention governance, payment-webhook controls and cross-tenant testing. It preserves the original five feature areas.

Principles:

- Each member owns a bounded feature area end-to-end: UI, API/backend, database changes, integration, tests, documentation and demonstration evidence.
- Customer-side roles (Super Admin, Admin, Team Leader, Member) are separate from platform-side roles (Platform Super Admin, Support Agent, Operations Agent).
- Member 05 owns the shared AI adapter and platform-operations integration; Members 01–04 still implement their own AI-facing feature work.
- Cross-cutting controls have one accountable owner and named contributors.
- Use the existing modular-monolith/PostgreSQL/Prisma architecture baseline. Do not introduce new infrastructure without an approved technical reason.
- Enforce permissions in backend/API/query paths. UI hiding is not authorization.
- v1.4 open decisions remain open; this allocation does not invent their policy values.

## 2. Final ownership overview

| Member | Feature ownership | Scope summary |
|---|---|---|
| 01 | Identity, Access, Organization & Tenant Lifecycle | Customer identity/organization; platform operator identity; tenant onboarding/lifecycle; deletion-approval workflow |
| 02 | Data Sources, Semantic Mapping, Data Quality & Support | Connectors, validation, mappings, quality profiling; support tickets and controlled recovery workflow |
| 03 | KPI Engine, Dashboards & Subscription/Billing | Deterministic KPI processing, targets/statuses/breaches; plans, subscriptions, PayHere/payment lifecycle |
| 04 | Alerts, Root Cause, Follow-up, Reports & Audit | Customer alerts and reports; platform audit oversight and support-action audit views |
| 05 | Shared AI Adapter, Control Console & Operations | Shared AI adapter/provider abstraction; Control Console shell; health, worker/scheduler and incident operations |

## 3. Member 01 — Identity, Access, Organization & Tenant Lifecycle

**Feature ownership:** Own identity, authentication, authorization, organization structure and tenant-lifecycle boundaries across the Customer Application and Control Layer.

### Customer Application ownership

- Customer authentication, invitation activation, mandatory MFA and recovery entry points for Super Admin, Admin, Team Leader and Member.
- Customer `Organization → OrganizationUnit(parent/child) → Team` hierarchy.
- Customer user lifecycle, permitted role assignment, Admin scope assignment, Team membership and membership/transfer history.
- Preserve invitation rules: only customer Super Admin invites Admins; Admin invites Team Leaders and Members; Team Leader and Member cannot administer users or Teams.
- Initial customer Super Admin provisioning as part of tenant onboarding; distinguish it from the first Platform Super Admin bootstrap.

### Control Layer ownership

- Platform operator identity boundary for Platform Super Admin, Support Agent and Operations Agent.
- Secure one-time deployment bootstrap for the first Platform Super Admin; invitation-based onboarding for additional platform operators.
- Tenant onboarding records and lifecycle orchestration: `PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED`.
- Provisioning failure/retry is a separate operational error state, not a normal tenant lifecycle state.
- Tenant deactivation and deletion-request/approval authorization workflow, including Platform Super Admin approval gate and retention-check hand-off. Actual retention-policy values remain open.
- Customer-app tenant access-gate integration: ACTIVE/eligible, SUSPENDED read-only, and PENDING/PROVISIONING/DEACTIVATED blocked from normal access.

### Frontend deliverables

- Customer login, invitation activation, MFA enrollment/verification and recovery-request initiation screens.
- Customer user/role/scope management and organization/unit/team management screens.
- Platform operator login/invitation/MFA and platform operator administration screens.
- Tenant onboarding, provisioning status/retry visibility, lifecycle status and deletion request/approval screens.

### Backend/API deliverables

- Authentication/session APIs, invitation APIs, TOTP enrollment/verification and recovery authorization checks.
- Central authorization policy integration using Role + Scope + Permission; enforce at API and query layer.
- Organization, OrganizationUnit, Team, membership and history services.
- Platform operator authentication/authorization guards kept separate from customer-role guards.
- Tenant provisioning/lifecycle transition APIs and tenant-context resolver; do not trust client-supplied tenant IDs.
- Tenant access-gating middleware/service used by customer APIs, jobs and export endpoints.
- Deletion request and approval orchestration; coordinate retention validation rather than inventing retention durations.

### Database deliverables

- Customer users, customer roles/permissions, organizations, organization units, teams, invitations, memberships and membership history.
- Platform operators, platform role assignments, platform invitations and MFA/recovery metadata.
- Tenant records, tenant lifecycle state, provisioning attempts/status and tenant-to-customer-organization linkage.
- Deletion request, approval and execution metadata with audit references; preserve tenant data until approved retention-safe execution.
- Reviewed Prisma migrations and agreed shared naming/tenant-key conventions.

### Testing and acceptance evidence

- Customer and platform login/invitation flows, 24-hour expiry and single-use tokens.
- TOTP MFA and recovery authorization; secrets/recovery codes must not be stored in plaintext.
- Customer role/scope permission boundaries and platform-role separation.
- Tenant lifecycle valid/invalid transitions, provisioning retry and no accidental activation.
- Cross-tenant IDOR/BOLA attempts, tenant-context spoofing and customer access gating.
- Suspended-tenant read-only integration, including mutation/export denial, with Members 03 and 04.
- Deletion cannot execute without Platform Super Admin approval and retention-check success.

### AI contribution

- Enforce authorization and tenant isolation before any AI request.
- Limit AI context to the requesting actor's currently authorized tenant/resources and minimum necessary fields.
- Coordinate with Member 05 on shared AI request identity/scope metadata; AI must not grant permissions or mutate tenant lifecycle.

### Dependencies and hand-offs

- Member 02 owns support-ticket and recovery-case workflow; Member 01 owns identity/session and actual recovery-authorization enforcement.
- Member 03 supplies tenant/subscription eligibility policy facts for billing-related gating; Member 01 owns lifecycle state and access-gate integration.
- Member 04 records/audits lifecycle and deletion actions; Member 05 exposes provisioning/health operational status.

## 4. Member 02 — Data Sources, Semantic Mapping, Data Quality & Support

**Feature ownership:** Own the customer data-ingestion/configuration pipeline and platform support/recovery-case workflow.

### Customer Application ownership

- Organization-owned data-source configuration, connection testing and source lifecycle.
- Raw-data validation and physical-field-to-SemanticVariable mapping.
- Data-quality profiling: completeness, validity/type, duplicates/uniqueness, freshness and range.
- Only ACTIVE sources feed KPI processing. Activation requires connection success, required mappings, valid validation configuration, acceptable quality and authorization.
- Provide safe data-quality context to authorized customer roles without treating data problems as poor KPI performance.

### Control Layer ownership

- Support Agent workflow for customer support tickets: intake, triage, assignment, updates and closure.
- Support-side account/MFA recovery case workflow: request capture, identity-verification evidence/status, approval hand-off where required, time-limited recovery-action coordination and audit hand-off.
- Do not expose passwords or TOTP secrets; do not let support workflow bypass Member 01's identity-authorization controls.

### Frontend deliverables

- Data-source list/configuration, connector setup, connection-test results and lifecycle-status screens.
- Physical-to-semantic field-mapping screens and validation-rule configuration screens.
- Data-quality results and issue indicators for completeness, validity, duplicates, freshness and range.
- Control Console support-ticket queue, ticket detail, assignment/status and recovery-case screens.

### Backend/API deliverables

- Connector configuration and connection-test APIs.
- Raw-data validation, mapping and profiling integration services; OpenMetadata profiling integration as specified.
- Source lifecycle transition/activation validation services.
- Support-ticket intake, triage, assignment, update and closure APIs with platform Support Agent authorization.
- Recovery-case APIs and workflow state; integrate with Member 01's verified identity/recovery action rather than directly changing credentials.

### Database deliverables

- Data-source configuration, source ownership/status, connection-test metadata, physical-to-semantic mappings, validation configuration/results and quality observations.
- Support tickets, assignments, ticket history and recovery request/case records.
- Tenant binding for tenant-owned source/support records and tenant isolation in queries.

### Testing and acceptance evidence

- Failed connections, invalid-credential handling without secret leakage, missing/invalid mappings and source lifecycle gates.
- Completeness, type/validity, duplicate, freshness and range findings.
- Inactive/failed/disabled sources cannot feed KPI calculation.
- Support-ticket authorization by platform role and tenant context.
- Recovery cases cannot bypass verification/approval and all sensitive actions are auditable.
- Tenant A support/data-source records cannot be accessed from Tenant B.

### AI contribution

- Prepare validated KPI/data-quality context for Member 03 explanations and Member 04 alert hypotheses.
- Expose missing, stale, invalid or low-quality input signals so AI cannot misrepresent data quality.
- Coordinate with Member 05's shared adapter; never pass credentials, raw evidence or unnecessary personal data.

### Dependencies and hand-offs

- Member 03 consumes validated SemanticVariable values and data-quality states for deterministic KPI calculation.
- Member 01 owns user/tenant identity and authorization; Member 02 owns support-case workflow and source/data quality.
- Member 04 owns audit views and notification/report evidence; Member 02 emits support-ticket/recovery events for audit.

## 5. Member 03 — KPI Engine, Dashboards & Subscription/Billing

**Feature ownership:** Own deterministic KPI truth and customer monitoring, plus platform plan/subscription/payment processing.

### Customer Application ownership

- KPI definition/assignment integration, explicit effective-dated targets and permitted target/threshold management.
- Restricted formula parser/validator and deterministic KPI calculation using SemanticVariable identifiers.
- KPI observations, canonical statuses `ON_TRACK`, `WARNING`, `CRITICAL`, `NO_DATA` and `STALE`, and KPIBreach detection.
- Role-scoped KPI dashboards and historical interpretation using the applicable target/configuration version.
- Preserve separation between KPIDefinition, KPIAssignment, KPITarget, KPIObservation, KPIStatus and KPIBreach.

### Control Layer ownership

- Platform plan configuration: plan records, feature/usage limits and effective-dated plan versions.
- Subscription lifecycle and billing records for monthly/annual USD subscriptions using PayHere.
- Configurable trial, payment-method setup at trial start, and trial-end charge only with explicit customer consent.
- Payment-failure retry/notification state during the independent 7-day grace period; coordinate tenant-suspension transition with Member 01.
- Cancellation preserves access until paid-period end, then tenant is suspended; subscription state and tenant lifecycle state must remain separate.
- Server-side payment-request creation, provider checksum/signature verification, idempotent webhook processing and verified payment-state transitions.

### Frontend deliverables

- KPI definition/assignment integration and authorized target/threshold-management screens.
- Role-scoped KPI dashboards, KPI history, NO_DATA/STALE and data-quality-context display.
- Control Console plan configuration, subscription overview, trial/payment status, invoice and billing-administration screens.

### Backend/API deliverables

- Restricted formula parser/validator and deterministic KPI calculation service; never use unrestricted `eval()`.
- Target validation and effective-date/version handling; KPI status and breach processing.
- Subscription, plan, trial, invoice, payment-attempt and payment-status APIs.
- PayHere server-side integration, signature/checksum verification, duplicate-notification idempotency and payment reconciliation.
- Subscription-eligibility service consumed by Member 01's tenant access gate; Member 03 must not independently mutate tenant lifecycle state.
- Ensure suspended-tenant exports are blocked through the shared authorization/gating contract with Members 01 and 04.

### Database deliverables

- KPI definitions, assignments, targets, observations, statuses and breach records.
- Plans, plan versions/limits, subscriptions, billing periods, invoices, payment attempts, provider references and payment-status transitions.
- Store effective-dated terms and payment event/idempotency keys; do not overwrite historical subscription terms.

### Testing and acceptance evidence

- Formula correctness, invalid formulas, prohibited formula syntax and multi-source semantic inputs.
- NO_DATA/STALE behavior, target validity/effective dates, status interpretation and breach detection.
- KPI results are unchanged by tenant suspension, cancellation or billing events.
- PayHere signature/checksum validation, duplicate-webhook idempotency, out-of-order/invalid callbacks and server-side payment-state source of truth.
- Trial consent, trial end, monthly/annual billing, failed-payment grace and cancellation at paid-period end.
- Suspended tenant cannot mutate or export, coordinating with Members 01 and 04.

### AI contribution

- Implement KPI explanations and dashboard-summary feature integration using Member 05's shared adapter.
- Pass authoritative deterministic KPI values/configuration versions as context; AI must never calculate or alter KPI truth, targets, thresholds or breach outcomes.
- Display AI explanations as advisory and distinguish them from authoritative KPI status.

### Dependencies and hand-offs

- Member 02 supplies validated SemanticVariable values and data-quality signals.
- Member 05 supplies the shared AI adapter; Member 03 owns KPI-explanation feature behavior.
- Member 01 owns tenant lifecycle state; Member 03 supplies subscription-eligibility and payment-state facts.
- Member 04 owns report/export authorization and audit views; Member 03 supplies KPI data contracts.

## 6. Member 04 — Alerts, Root Cause, Follow-up, Reports & Audit

**Feature ownership:** Own customer alert lifecycle and reporting/audit experiences, plus platform audit-oversight presentation and queries.

### Customer Application ownership

- KPIBreach-to-Alert workflow: `OPEN → ACKNOWLEDGED → RESOLVED`.
- Role-authorized acknowledgement, escalation and resolution; Member cannot resolve, Team Leader resolves only in assigned Team, Admin in assigned scope and Super Admin organization-wide when authorized.
- Root-cause categories/notes, follow-up records and mandatory resolution-reason/follow-up checks.
- Notification-event presentation and customer in-app/email notification views.
- PDF summaries, CSV exports and customer audit-event views with role/scope filtering, masking and export limits.

### Control Layer ownership

- Platform audit-event viewing and support-action history for authorized platform operators.
- Audit views for tenant lifecycle, operator actions, support/recovery, subscription/payment and deletion events; expose only authorized metadata and masked fields.
- Platform audit access itself must be audited; platform operators have default-deny access to customer business data.

### Frontend deliverables

- Alert list/detail, acknowledgement/escalation/resolution forms and root-cause/follow-up screens.
- Notification inbox and delivery status where visible to the customer.
- PDF/CSV report and export screens, export status and authorized audit views.
- Control Console platform audit search/filter/detail and support-action history screens.

### Backend/API deliverables

- Alert lifecycle APIs and state-transition validation; no direct OPEN → RESOLVED.
- Escalation-scheduler integration and notification-delivery/retry orchestration (up to three retries, in-app/email).
- Root-cause category/note and follow-up APIs; enforce required reason/follow-up before resolution.
- Report generation/export authorization, masking, synchronous 10,000-row limit and asynchronous handling above that limit.
- Customer-scoped audit queries and platform audit-metadata queries with platform Role + Scope + Permission checks.
- Audit-event contracts for Member 01 lifecycle/deletion, Member 02 support/recovery and Member 03 subscription/payment operations.

### Database deliverables

- Alerts, acknowledgement, escalation and resolution records; root-cause categories, notes and follow-ups.
- Notification jobs/delivery attempts and relevant audit-event records.
- Export/report job metadata and platform/customer audit-query metadata as required by the agreed schema.
- Do not hard-delete referenced root-cause categories or historical audit evidence.

### Testing and acceptance evidence

- Allowed alert transitions, acknowledgement concurrency and escalation timing.
- Mandatory resolution reason and follow-up completion; Member cannot resolve.
- Notification retry limits and delivery outcomes.
- Report scope, masking, 10,000-row synchronous limit, asynchronous larger exports and 15-minute expiring links where applicable.
- Suspended-tenant exports are denied.
- Platform audit role/scope filters, masking, audit-of-audit and default-deny customer business-data access.
- Lifecycle/payment/recovery/deletion events from other members appear with correct actor, tenant, timestamp and outcome.

### AI contribution

- Implement AI-assisted possible-cause hypotheses for authorized alerts and follow-up suggestions.
- Keep AI outputs advisory; human root-cause records, alert transitions and resolution decisions remain authoritative.
- Do not let AI create/resolve alerts or change KPI truth.

### Dependencies and hand-offs

- Member 03 supplies KPIBreach and deterministic KPI context; Member 04 owns Alert lifecycle.
- Members 01, 02 and 03 emit audit events using a shared event schema; Member 04 owns audit query/view and event-completeness tests.
- Member 05 supplies platform health/incident signals; Member 04 owns audit display, not infrastructure monitoring.

## 7. Member 05 — Shared AI Adapter, Control Console & Platform Operations

**Feature ownership:** Own shared AI integration infrastructure and platform operational visibility; coordinate all cross-role AI feature integrations.

### Customer Application ownership

- Shared approved/configurable AI adapter contract used by all customer roles.
- Customer-facing AI service orchestration, provider abstraction, timeouts, safe response validation and AI-unavailable/manual fallback behavior.
- Basic anomaly-insight infrastructure/presentation shared across authorized dashboards, without writing KPI status or alerts.

### Control Layer ownership

- Control Console shell/navigation and platform overview aggregation.
- Platform health indicators: application health, database connectivity, background worker and scheduler status, errors and incidents.
- Operational status aggregation and incident/operations overview for Operations Agent.
- Platform operator experience must respect the separate Platform Super Admin, Support Agent and Operations Agent roles.

### Frontend deliverables

- AI insight panels and common advisory-state presentation (`AI_UNAVAILABLE`, empty, denied and error states).
- Control Console shell/navigation, tenant overview summary, health indicators, worker/scheduler status and incident/operations screens.

### Backend/API deliverables

- Configurable AI adapter/provider abstraction and shared request/response handling.
- AI timeouts, provider-failure handling, invalid-response rejection, safe output handling and adapter contract versioning.
- Health endpoints and operational-status aggregation for application, database, worker and scheduler.
- Background-job/incident-status APIs and integration with operational notifications.
- Enforce AI-adapter boundary: authorization is checked by feature/backend policy before model call; adapter cannot grant permissions or mutate application state.

### Database deliverables

- AI insight metadata required by the approved design and platform operational/incident records.
- Coordinate shared schema changes with feature owners; avoid duplicating domain tables owned by Members 01–04.
- Keep provider credentials in managed secrets; never store secrets in database plaintext or source control.

### Testing and acceptance evidence

- Provider timeout/failure, invalid/malformed responses and adapter contract compatibility.
- Prompt-injection/unsafe-output handling and no privileged state mutation.
- AI permission boundaries and tenant isolation in collaboration with Member 01.
- Health endpoints, database/worker/scheduler failure states and incident aggregation.
- End-to-end Control Console navigation and integration with tenant, support, subscription and audit modules.

### AI contribution

- Own the shared adapter and integration contract, not all role-specific AI feature development.
- Coordinate and review AI implementations by Members 01–04; maintain shared request/response conventions and advisory labeling.
- Ensure anomaly insights are cues only; deterministic KPI engine and Alert lifecycle remain authoritative.

### Dependencies and hand-offs

- Member 01 supplies authenticated actor, tenant and authorization context; Member 05 must not infer or broaden scope.
- Members 02–04 supply their feature-specific AI use cases and validated/minimized context.
- Member 04 owns audit-event visibility; Member 05 owns health/incident operations.

## 8. Mandatory shared contracts and cross-member ownership

| Contract | Accountability / boundary |
|---|---|
| Authorization and tenant context | Member 01 accountable; all members enforce in their APIs/queries. Platform roles remain distinct from customer roles. |
| Support/recovery | Member 02 owns ticket/case workflow; Member 01 owns identity-verification enforcement, session/recovery action and customer account security; Member 04 owns audit visibility. |
| Tenant lifecycle and gating | Member 01 owns lifecycle and access gate; Member 03 provides subscription eligibility/payment facts; Member 04 enforces export/report restrictions; Member 05 reports operational status. |
| KPI truth | Member 03 owns deterministic calculation and status; Member 02 owns source quality/mapping inputs; Member 04 owns breach-to-alert workflow; AI cannot alter any of them. |
| Audit | Every feature owner emits complete audit events; Member 04 owns shared event-schema conventions, platform/customer audit query and views. Member 04 is not responsible for generating facts owned by others. |
| AI | Member 05 owns adapter; Members 01–04 own role/feature-specific AI contribution and tests. |
| Database migrations | Each feature owner authors migrations for owned domain tables; shared schema changes require review by affected owners and one agreed migration workflow. |
| Notifications | Member 04 owns notification orchestration/retries; each feature owner emits domain events; Member 05 may expose platform operational delivery health. |
| Evidence and privacy | Customer evidence remains private, scanned before access and tenant-bound; no raw evidence or secrets passed to AI by default. |

## 9. Shared implementation and academic evidence rules

- Each member must personally demonstrate assigned frontend, backend/API, database work, integration, tests and documentation.
- Every member must show at least one meaningful AI-related implementation/integration contribution and explain the AI safety boundary.
- Every protected operation must be tested at API/query level; hiding controls in the frontend is insufficient.
- Use unit, integration/API, security and end-to-end tests. Include cross-tenant isolation, tenant lifecycle, payment-webhook idempotency, recovery, deletion/retention, export gating and KPI truth-preservation tests.
- Keep API response/error formats, validation, naming, migration rules, environment configuration, branch/PR workflow and audit-event schema consistent.
- Maintain feature-level tickets and evidence: commits/PRs, migrations, tests, screenshots/demo steps and concise technical notes.
- Balance actual estimated effort including integration, code review, debugging, test data, documentation and demonstrations; rebalance if one member's workload is materially higher.

## 10. Scope and approval note

This allocation is an implementation-planning proposal derived from the uploaded v1.4 requirements and the existing five-member distribution. It does not close v1.4 open decisions, claim supervisor approval, prove implementation or claim successful runtime/UML tests. The v1.4 pack states that the Control Layer must still be integrated into affected cross-role authorization, tenant gating, database, API, UML, test and deployment specifications.

## 11. Appendix – Source audit summary

- Preserved the original feature-area split: Member 01 identity/organization; Member 02 sources/mapping/quality; Member 03 KPI/dashboard/subscription; Member 04 alerts/follow-up/reports/audit; Member 05 AI adapter/operations.
- Corrected the original scope statement: Control Layer is a mandatory MVP module under NUW-D-020, not merely a proposed optional allocation.
- Added distinct platform-side roles and operator MFA, tenant lifecycle and gating, PayHere-specific payment controls, deletion/retention workflow, platform audit, health and cross-tenant testing.
- Retained the v1.2 customer-role boundaries and v1.3 AI capability split; no role permission was expanded by this work distribution.


## 12. Implementation-readiness status addendum — 19 November 2026

This is the original pre-scaffold status note and is retained as historical context. Its statements that the shared app/API scaffolds, shared contracts, CI and test harness were absent were superseded by PR #32 and PR #33, merged later on 19 November 2026. The latest authoritative position is recorded in Section 14 and in docs/development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md.

At the time this original note was prepared, the v1.5 ERD and initial Prisma schema were present, PR #22 was merged, and Prisma 7.10.1 format/validate/generate passed in a contributor-reported local environment. No initial PostgreSQL migration had been generated/replayed; remaining ownership-chain and SupportTicket tenant checks were pending; and the Phase 3 security/tenancy acceptance gate had not been met.

## 13. Team-lead shared-foundation ownership overlay — 19 November 2026

The project owner has explicitly confirmed they are Member 01 and the Team Lead, and will personally own and implement the Shared Development Foundation in addition to Member 01's feature work. This latest execution assignment supersedes the earlier readiness-only suggestion that Member 05 prepare the shared scaffold; it does not alter the canonical ERD, closed decisions or underlying domain ownership.

- **Team Lead / Member 01:** the initial monorepo/workspace, NestJS modular-monolith API shell, React/Vite customer-web and control-console shells, shared contracts package, root scripts, safe environment pattern, health/readiness endpoint and CI/test scaffold are now implemented and merged through PR #32/#33. The next ownership focus is identity, access control, organization and tenant lifecycle/security.
- **Member 05:** implement the configurable AI adapter, safe AI integration, Control Console operational functionality, health/incident features and tests on top of the shared foundation. Do not create a competing scaffold or duplicate Members 01–04 domain tables.
- **Members 02–04:** retain their existing domain ownership and may proceed with independent contracts, pure logic, fixtures and test matrices while the shared foundation and security gates are built.

The original work-distribution allocation above remains preserved as source history. This dated overlay is the latest explicit implementation ownership update.


## 14. Shared foundation completion and remaining gates — 19 November 2026

**Completed:** PR #32 merged the initial shared application scaffold; PR #33 merged the linked CommonJS/Vite development fix. CI run #6 passed install, Prisma validation, workspace typecheck, API and frontend builds, and all three shared-contract smoke tests. Contributor screenshots confirm local npm test 3/3, API startup/liveness and both frontend screens rendering. See [Shared Foundation Verification Record](../development/SHARED_FOUNDATION_VERIFICATION_2026-11-19.md).

**Team Lead / Member 01:** scaffold ownership is fulfilled for the first workspace baseline. The current primary work moves to tenant ownership integrity, customer/platform authentication, invitation activation, MFA/recovery, backend Role + Scope + Permission, server-derived tenant context, organization structure and tenant lifecycle.

**Member 05:** implement the approved AI adapter, Control Console operational features, platform health/incident operations and associated tests on the merged scaffold. Do not create a second app/API/shared workspace.

**Members 02–04:** continue their allocated domain logic, fixtures, contracts and tests. Integrate persistent/database-dependent modules through the canonical schema, one ordered migration stream and Member 01's authorization/tenant boundary.

**Still not complete:** initial PostgreSQL migration/replay, candidate invariant disposition, ownership-chain and SupportTicket/AuditEvent enforcement, two-tenant database/API tests, authentication/MFA, runtime authorization, tenant lifecycle and full feature modules. Shared scaffold completion does not open the Phase 4 database/security gates by itself.
