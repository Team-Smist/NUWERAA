# Canonical ERD Baseline — v1.6 Reference

> **Design authority:** This document records the approved logical ERD baseline and the verification evidence linked at the package commit (`75b686815e742a65d5e516df9c5057ab2fa557bf`). The approved model remains the design baseline unless the project owner approves a versioned change. The GitHub links below are intentionally commit-pinned for reproducibility; they are not claims that the repository's `main` has not advanced. Check live GitHub before relying on current implementation or artifact availability.

## Approved logical model

- Name: NUWERAA v1.5 Canonical Master ERD.
- Approval: project owner explicitly approved it on 18 November 2026 as the Prisma derivation baseline.
- Size: 81 entities, 156 distinct parent-child relationship pairs, 10 draw.io pages.
- ERD clarifications: ERD-CL-01 through ERD-CL-07 separately approved.
- Static model validation report: PASS for listed structural checks.
- PDF render verification: PASS; ten pages rendered and visually inspected with no clipped boxes/broken-glyph artefacts reported.
- Draw.io source: ten pages and unique IDs; source build checks reported PASS. The current repository notes that the post-integration round-trip was not rerun and final client-side diagrams.net compatibility confirmation remains an open check.

## Important entity groups

The full entity name list and counts are in `ERD/MODEL_INVENTORY.json`; the parent-child table is in `ERD/RELATIONSHIP_REGISTER.md`.

- Tenancy/billing: Tenant, Plan, PlanVersion, Subscription and related payment/deletion-history entities.
- Organization/customer identity: Organization, OrganizationUnit, Team, User, RoleAssignment, RoleAssignmentScope, invitations, MFA/session entities, TeamLeaderAssignment and TeamMembership.
- Platform identity/operations: PlatformOperator, Platform role/scope, invitations/MFA/sessions, SupportTicket, RecoveryCase and OperationalIncident.
- Data: DataSource, access grants, activation requests, ingestion/quality/validation, PhysicalField, SemanticVariable and FieldMapping.
- KPI: KPIDefinition/version/formula variable, assignment, target, observation, status, breach and anomaly result.
- Alerts/people operations: Alert, AlertEscalation, root cause, follow-up, TeamActivity, Comment, Evidence/version and Notification/delivery attempts.
- AI/governance: AIInsight and typed links, OrganizationStructureDraft, ExportJob and AuditEvent.

## ERD interpretation constraints

- `Tenant` and `Organization` are separate; Tenant : Organization = 1:1.
- `OrganizationUnit` hierarchy is dynamic; do not hard-code branch/division/department.
- Customer `User` and platform `PlatformOperator` are separate identity tables.
- Customer access is `RoleAssignment` + `RoleAssignmentScope`; no generic `ScopeAssignment`.
- Team Leader assignment and Member Team membership are separate, time-preserving records.
- KPI formula maps semantic variables, not vendor physical field names.
- KPIStatus can represent `NO_DATA`; KPIBreach is separate from Alert.
- Comment/Evidence use explicit typed parent FKs, not a generic polymorphic resource ID.
- RecoveryCase is separate, optionally linked to SupportTicket.
- AuditEvent is the unified append-only CUSTOMER/PLATFORM/SYSTEM audit envelope.

## Canonical design links pinned to main commit

- [Editable v1.5 Master ERD (draw.io)](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/NUWERAA_v1.5_Canonical_Master_ERD.drawio)
- [Canonical ERD PDF](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/NUWERAA_v1.5_Canonical_Master_ERD.pdf)
- [Model validation report](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/ERD_MODEL_VALIDATION_REPORT.md)
- [PDF render verification](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/ERD_PDF_RENDER_VERIFICATION.json)
- [Draw.io build verification](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/ERD_DRAWIO_BUILD_VERIFICATION.json)

This package does not duplicate the application source or binary ERD files. Use the pinned repository links to inspect the artifacts as they existed at the package baseline; check the latest approved repository revision for newer artifacts; use original v1.2/v1.3 role diagrams in the source archive only as historical context.
