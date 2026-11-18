# NUWERAA v1.5 - ERD Design Clarifications (User Approved)

**Approval evidence:** The user approved all seven proposed ERD defaults in the conversation on 18 November 2026. These are ERD modelling clarifications, not replacements for D-032-D-052 or the closed v1.2 decisions.

| Ref | User-approved modelling default | ERD implementation |
|---|---|---|
| ERD-CL-01 | One active customer role per User within the Organization. Role changes preserve history. | `RoleAssignment` rows are effective-dated; a partial unique constraint allows at most one active row per User/Organization. |
| ERD-CL-02 | KPI definitions and Semantic Variables are organization-owned. Shared template catalog is deferred. | `KPIDefinition.organizationId` and `SemanticVariable.organizationId` are mandatory FKs. |
| ERD-CL-03 | Member context/comments/evidence attach only to Alert, KPIObservation, or TeamActivity using explicit FKs. | `Comment` and `Evidence` have three nullable typed parent FKs with a CHECK requiring exactly one. No polymorphic `resourceType/resourceId` FK. |
| ERD-CL-04 | One current Root Cause record and one current Follow-up record per Alert. | `RootCauseRecord.alertId` and `FollowUpRecord.alertId` are UNIQUE. Edits are audited. |
| ERD-CL-05 | Recovery is a separate case linked optionally to support ticket. | `SupportTicket` 1-to-0..1 `RecoveryCase`; `RecoveryAction` records single-use, 30-minute actions using token hashes. |
| ERD-CL-06 | Data Source access grants are limited to OrganizationUnit or Team scopes; no direct individual-user grants in MVP. | `DataSourceAccessGrant` requires exactly one of `organizationUnitId` or `teamId`; allowed verbs are child `DataSourceAccessPermission` rows. |
| ERD-CL-07 | Use versioned plans and preserve subscription history; changes apply next billing period without proration. | `Plan`/`PlanVersion`, `Subscription`, `SubscriptionChange`; no prorated mid-cycle adjustment model. |

## Explicit interpretation boundaries

- These clarifications do not override D-043: customer access remains `RoleAssignment` + `RoleAssignmentScope`; Team Leader assignment and Member membership remain separate.
- `AdminCoverageAssignment` remains the v1.3 time-bounded subset-delegation mechanism; it does not change permanent RoleAssignments.
- Tenant and Organization lifecycles remain separate from Subscription state.
- The full retention schedule remains deferred; deletion execution is disabled.
- Exact plan names/prices/feature limits/tax values remain configurable; no commercial values are invented.
