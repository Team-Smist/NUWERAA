# Database Design

## Source baseline

Use the logical domain model in the v1.4 source ZIP as the starting point:

- Super Admin shared core-domain class diagram.
- Admin, Team Leader and Member role-relevant logical domain projections.
- v1.2 Cross-Role Canonical Model §§3–6.
- v1.4 Control Layer Requirements Baseline §§3–13.
- Audited five-member work distribution.

The role diagrams are logical projections; they do not replace the shared model or constitute a final physical ERD.

## Required design decisions before Prisma implementation

1. Produce one integrated ERD for Customer Application and Control Layer.
2. Confirm Tenant-to-Organization cardinality/linkage; do not infer it.
3. Keep customer identity/role assignments separate from platform operator identity/platform role assignments.
4. Keep RoleAssignment as the source of role/admin scope. If ScopeAssignment is retained, define a distinct resource-level grant meaning; do not duplicate role scope.
5. Keep KPIDefinition, KPIAssignment, KPITarget, KPIObservation, KPIStatus and KPIBreach separate.
6. Tenant-bind tenant-owned rows and enforce isolation in relationships and queries. Platform-wide rows may be tenantless.
7. Preserve effective-dated targets, membership/transfer history, subscription terms and audit history.
8. Agree one canonical Prisma schema and migration workflow across all five feature owners.

## Candidate platform entities (logical candidates, not final schema)

The v1.4 requirements and work allocation imply that the design must consider Tenant, TenantOrganization, PlatformOperator, PlatformRoleAssignment, PlatformInvitation, operator MFA/recovery metadata, ProvisioningAttempt, Plan/PlanVersion, Subscription, billing period/invoice/payment attempt/provider-notification idempotency, SupportTicket, RecoveryCase, DeletionRequest, DeletionApproval, PlatformAuditEvent and operational health/incident records.

Field lists, cardinalities, retention and constraints must be reviewed before migration. CL-OPEN-01 through CL-OPEN-12 remain open.

**No physical Prisma schema or migration is approved by this README.** Final schema work follows integrated ERD review and recorded decisions.
