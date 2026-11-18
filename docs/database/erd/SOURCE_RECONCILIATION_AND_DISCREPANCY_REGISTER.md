# NUWERAA v1.5 - Master ERD Source Reconciliation & Discrepancy Register

## Superseded role-projection conflicts

| Source issue | Older projection | Governing source / user-approved default | Master ERD treatment |
|---|---|---|---|
| Admin scopes | Admin ERD contains `ScopeAssignment`. | D-043 mandates `RoleAssignment` + `RoleAssignmentScope`; no competing generic `ScopeAssignment`. | Omitted `ScopeAssignment`; `RoleAssignmentScope` is canonical. |
| Customer vs platform identity | Earlier role ERDs show one `User` entity only. | v1.4 Control Layer and D-034/D-044 distinguish customer and platform identity domains. | Separate `User` and `PlatformOperator` tables and separate role/MFA/session/invitation records. |
| Tenant and Organization | Earlier customer ERDs have Organization only. | D-032 requires Tenant : Organization = 1:1. | `Tenant` and `Organization` linked with unique `Organization.tenantId`. |
| Semantic/KPI ownership | Earlier role diagrams omit ownership or allow common KPI catalog interpretation. | User-approved ERD-CL-02: definitions and semantic variables are organization-owned. | Both entities have mandatory `organizationId`; shared blueprint library deferred. |
| Comments/evidence references | Older Member projection uses generic `resourceId`. | User-approved ERD-CL-03 requests explicit relational parent references. | Typed FKs to Alert, KPIObservation or TeamActivity; exactly one parent per row. |
| Root cause / follow-up cardinality | Older Team Leader and Member projections show one-to-many. | User-approved ERD-CL-04 selects one current record of each per Alert. | Unique Alert FK in `RootCauseRecord` and `FollowUpRecord`; audit changes. |
| Recovery | Earlier Control Layer describes support and recovery flow but no finalized relational split. | User-approved ERD-CL-05 selects a separate RecoveryCase linked to a SupportTicket. | `RecoveryCase` + `RecoveryAction`, linked to `SupportTicket` with 0..1 cardinality. |
| Data Source access scope | Old ERD has a scopeType and optional unit/team IDs. | D-07 explicit scoped access; user-approved ERD-CL-06 excludes individual grants. | Typed Unit or Team FK + child permission rows; exactly one scope FK. |
| Source activation workflow | Older role projections show DataSource lifecycle and test/validation runs but do not clearly retain an activation request as a separate record. | v1.2 source lifecycle requires Admin test/request and Super Admin final activation; D-045/D-046 define source/quality gates. | `DataSourceActivationRequest` links the request, reviewer and validation run; activation still requires all D-07 gates. |
| Billing terms | Initial Control Layer has trial/provider/payment model but no fully versioned subscription schema. | D-038-D-041 and user-approved ERD-CL-07. | `PlanVersion`, historical `Subscription`, `SubscriptionChange`, consent, method ref, attempts, grace, provider events. |
| KPI formula/version | Earlier class ERDs store formula/version on KPIDefinition and target JSON/comparison fields. | D-06 and D-047 require reproducible formula + effective-dated target semantics. | `KPIDefinitionVersion`, `KPIFormulaVariable`, effective-dated `KPITarget`, period-addressable observation/status. |
| Anomaly detection | Earlier role ERDs show AIInsight but not a separate deterministic anomaly-result record. | D-048 defines rolling median + MAD, minimum 20 prior observations, modified Z-score 3.5 and advisory-only behavior; D-049 separately permits AI anomaly explanations. | `AnomalyDetectionResult` stores algorithm/result metadata; optional `AIInsightAnomaly` links a generated explanation. Neither changes KPI truth or alert state. |
| Audit | Older customer role diagrams show one simple actorId. | D-044 specifies a single append-only AuditEvent for CUSTOMER/PLATFORM/SYSTEM. | One `AuditEvent`, domain-specific actor FKs / system key, optional tenant/org refs. |

## Deliberately not modelled as ordinary business entities

- Raw connector credentials, passwords, TOTP secrets, recovery codes and payment card/bank secrets are never stored in plaintext. The ERD contains encrypted TOTP secret fields, hashes, token/provider references and secret-manager references only.
- Raw source rows are not assumed to live in the NUWERAA transactional schema; source ingestion and profiling metadata are modelled, not an enterprise data warehouse.
- Health probes/metrics are read from observability endpoints; only operational incidents and updates are modelled here.
- AI raw request payloads are not persisted. `AIInsight` retains generated output and metadata; hierarchy drafts are proposals until human confirmation.
- Permanent tenant deletion execution is not modelled as an executable job while D-035 retention/legal-hold policy remains incomplete.

## Items still deferred / release-gated

- Full retention schedule, legal holds, backup expiry and deletion verification (D-035); irreversible deletion blocked.
- Exact commercial plan names/prices/usage limits/tax treatment (D-040); PlanVersion values remain configurable.
- PayHere account-specific trial/recurring/webhook/sandbox/live reconciliation verification (D-038-D-041).
- Full detailed platform role/scope/permission matrix implementation and security tests (D-034/D-050); role and scope records are modelled but guards remain backend responsibilities.
- Production hosting, email provider, managed secrets, monitoring configuration and runbooks (D-050).
- Prisma CLI validation and database migrations are not included in the logical ERD artifact and must be verified separately.
