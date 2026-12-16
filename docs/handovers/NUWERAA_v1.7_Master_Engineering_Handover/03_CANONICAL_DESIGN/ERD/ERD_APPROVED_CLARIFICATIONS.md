# User-Approved ERD Clarifications — ERD-CL-01 to ERD-CL-07

Approval evidence: project owner approved all seven defaults on 18 November 2026. They supplement, and do not replace, D-032–D-052 or the 15 closed v1.2 decision groups.

| ID | Approved modelling default | Canonical treatment |
|---|---|---|
| ERD-CL-01 | One active customer role per User within Organization; preserve role history. | Effective-dated `RoleAssignment`; at most one active per User/Organization. |
| ERD-CL-02 | KPI definitions and Semantic Variables are organization-owned. | Mandatory `organizationId`; shared template catalog deferred. |
| ERD-CL-03 | Comments/evidence attach only to Alert, KPIObservation or TeamActivity. | Explicit nullable FKs; exactly one parent is non-null. |
| ERD-CL-04 | One current Root Cause and one current Follow-up per Alert. | Unique Alert FK for each; edits audited. |
| ERD-CL-05 | Recovery is separate and optionally linked to a SupportTicket. | `RecoveryCase` + `RecoveryAction`; action token hash, single-use, 30-minute expiry. |
| ERD-CL-06 | DataSource access grant scopes are OrganizationUnit or Team only; no direct individual grants in MVP. | Exactly one typed scope FK plus child permission records. |
| ERD-CL-07 | Version plans and preserve subscriptions; changes next billing period, no proration. | `Plan`/`PlanVersion`, Subscription history and `SubscriptionChange`. |

Interpretation boundaries: D-043 still governs customer access via `RoleAssignment` + `RoleAssignmentScope`; AdminCoverageAssignment remains time-bounded subset delegation; Tenant/Organization lifecycles are separate from Subscription; retention remains partly deferred; commercial values remain configurable/not invented.

Pinned source: [ERD_DESIGN_CLARIFICATIONS_USER_APPROVED.md](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/erd/ERD_DESIGN_CLARIFICATIONS_USER_APPROVED.md).
