# Canonical ERD Source Reconciliation — Summary

Older role diagrams are projections and may conflict with the approved integrated Master ERD. The canonical treatment is:

- No generic `ScopeAssignment`; use `RoleAssignment` + `RoleAssignmentScope` (D-043).
- Customer `User` and `PlatformOperator` are distinct identity domains (D-034/D-044).
- Tenant and Organization are separate with 1:1 binding (D-032).
- KPI definitions/Semantic Variables are organization-owned (ERD-CL-02).
- Comment/Evidence typed FKs, one current RootCause/FollowUp per Alert, and separate RecoveryCase follow ERD-CL-03–05.
- DataSourceAccessGrant is OrganizationUnit or Team scoped only (ERD-CL-06).
- Versioned plans/subscription history, no proration (ERD-CL-07).
- Source activation has a separate request/reviewer/validation record; all D-07 gates apply.
- AnomalyDetectionResult is deterministic rolling median + MAD, minimum 20 prior observations, modified Z-score threshold 3.5, advisory only.
- One append-only AuditEvent supports CUSTOMER/PLATFORM/SYSTEM actor domains.

Deferred/release-gated: full retention/legal hold, exact plan/commercial/tax values, account-specific PayHere verification, platform permission guards/security tests, production hosting/email/secrets/monitoring/runbooks, migration and runtime DB constraints.

Pinned full source: [SOURCE_RECONCILIATION_AND_DISCREPANCY_REGISTER.md](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/erd/SOURCE_RECONCILIATION_AND_DISCREPANCY_REGISTER.md).
