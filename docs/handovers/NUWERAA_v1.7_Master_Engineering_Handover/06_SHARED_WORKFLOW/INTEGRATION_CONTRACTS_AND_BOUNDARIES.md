# Shared Integration Contracts and Boundaries

## Actor / tenant context

The shared package currently has compile-time types for customer and platform resolved actor contexts. They are not runtime security. The API must construct these contexts only after authenticating the correct identity domain and resolving tenant, organization, scope and permissions server-side. Never trust IDs or role names submitted by a browser as authorization evidence.

## Identity domains

- Customer: `User`, customer role assignment, customer invitation, MFA factor/recovery code/session.
- Platform: `PlatformOperator`, platform role assignment/scope, platform invitation, MFA factor/recovery code/session.
- No implicit conversion or shared login identity between the two domains.

## Permissions

Authorization is Role + Scope + Permission with default deny. Supported verbs: VIEW, CREATE, UPDATE, DELETE, EXPORT, ASSIGN, APPROVE, ADMINISTER. UI visibility is never the security boundary.

## Data-to-KPI contract

Physical Field → Semantic Variable → KPI Formula. Formula variables refer to semantic variable identifiers, not connector/vendor column names. Only ACTIVE sources feed calculation. Missing required input produces NO_DATA; stale input produces STALE; processing error is not poor performance.

## KPI truth

Deterministic calculation is authoritative. AI may summarize/explain or propose hypotheses but never sets KPI value/status, targets, formulas, assignment or breach state.

## Alert contract

KPIBreach is detection; Alert owns OPEN → ACKNOWLEDGED → RESOLVED. OPEN cannot resolve directly. Resolution reason and mandatory completed follow-up are required. Member cannot resolve. All transitions are authorized/audited.

## Audit/notification contract

One append-only AuditEvent envelope supports CUSTOMER/PLATFORM/SYSTEM actors. Each domain owner emits its own event facts. Member 04 maintains the shared convention/views. Notifications are in-app/email with up to three retries under approved policy.

## Cross-member dependencies

- M01 provides authenticated actor/tenant/authorization boundary for all members.
- M02 provides validated SemanticVariable data and quality state to M03.
- M03 provides KPI observations/status/breaches to M04; billing/subscription eligibility facts coordinate with M01 for tenant lifecycle.
- M04 provides alert/audit/notification/report event conventions consumed by all.
- M05 provides advisory AI adapter and Control Console/operations on existing shared workspace; AI calls must follow the M01 permission boundary and member-owned context.
