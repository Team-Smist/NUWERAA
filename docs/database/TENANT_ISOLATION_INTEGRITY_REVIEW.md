# NUWERAA v1.5 — Tenant Isolation Integrity Review

**Status:** Static review with a post-PR #22 schema-status addendum dated 19 November 2026. Ownership-chain enforcement design approval, PostgreSQL migration and runtime tests remain pending.
**Baseline:** main commit 11a6860, prisma/schema.prisma (81 models), reviewed 19 November 2026.

## 1. Purpose and validation boundary

This review examines direct Prisma foreign-key relations whose referenced parent model contains `organizationId`. It asks whether the child row's FK is constrained to a parent row belonging to the same Organization.

This is a static schema inspection, not proof of an exploitable runtime vulnerability. It does not test application service authorization, generated SQL, PostgreSQL constraints, triggers, or row-level security. Prisma `validate`/`generate` passing does not itself prove tenant isolation.

## 2. Static findings

- Prisma models inspected: **81**.
- Direct relation edges to a parent model carrying `organizationId`: **86**.
- Child tables already carrying `organizationId`: **24** relation edges (composite-FK candidates, after confirming parent composite uniqueness).
- Child tables carrying neither `organizationId` nor `tenantId`: **61** relation edges (must be protected through an ownership chain, trigger, or an explicitly approved tenant key).
- Child table carrying `tenantId` but not `organizationId`: **1** relation edge(s) (Tenant-to-Organization mapping must be validated).

**Interpretation:** A single-column FK such as `teamId -> Team.id` proves that the Team exists. By itself, it does not prove that Team belongs to the same Organization as the child row, actor, or related scope.

## 3. Candidate composite-FK edges

These child tables already have organizationId. The 24 relation fields listed below were converted to composite references by merged PR #22, using child (foreignKey, organizationId) to parent (id, organizationId). This confirms the Prisma schema declaration only; it does not prove that PostgreSQL has installed the corresponding constraints because no migration has been generated or replayed. Treat this table as the original candidate inventory and verify every listed relation against the current schema before migration approval.

| Child model | Relation field | Parent model | Child FK field(s) |
|---|---|---|---|
| `AIInsight` | `userByRequestedByUserId` | `User` | `requestedByUserId` |
| `OrganizationStructureDraft` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `OrganizationStructureDraft` | `userByConfirmedByUserId` | `User` | `confirmedByUserId` |
| `CustomerInvitation` | `userByInvitedByUserId` | `User` | `invitedByUserId` |
| `CustomerInvitation` | `userByAcceptedUserId` | `User` | `acceptedUserId` |
| `CustomerInvitation` | `teamByInitialTeamId` | `Team` | `initialTeamId` |
| `AdminCoverageAssignment` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `DataSource` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `DataSource` | `userByActivatedByUserId` | `User` | `activatedByUserId` |
| `ExportJob` | `userByRequestedByUserId` | `User` | `requestedByUserId` |
| `AuditEvent` | `userByActorUserId` | `User` | `actorUserId` |
| `KPIDefinition` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `KPIAssignment` | `kpiDefinitionByKpiDefinitionId` | `KPIDefinition` | `kpiDefinitionId` |
| `KPIAssignment` | `organizationUnitByTargetOrganizationUnitId` | `OrganizationUnit` | `targetOrganizationUnitId` |
| `KPIAssignment` | `teamByTargetTeamId` | `Team` | `targetTeamId` |
| `KPIAssignment` | `userByTargetMemberUserId` | `User` | `targetMemberUserId` |
| `KPIAssignment` | `userByTargetTeamLeaderUserId` | `User` | `targetTeamLeaderUserId` |
| `KPIAssignment` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `RootCauseCategory` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `TeamActivity` | `teamByTeamId` | `Team` | `teamId` |
| `TeamActivity` | `userByOwnerUserId` | `User` | `ownerUserId` |
| `TeamActivity` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `OrganizationUnit` | `parentUnit` | `OrganizationUnit` | `parentUnitId` |
| `Team` | `organizationUnitByOrganizationUnitId` | `OrganizationUnit` | `organizationUnitId` |

Special handling: `AuditEvent` carries both `organizationId` and `tenantId`; its actor, tenant, and organization references need a coherent actor-domain/tenant-org consistency rule, not only a generic composite FK.

## 4. Ownership-chain relations without a tenant key on the child

These child rows do not contain `organizationId` or `tenantId`. Do not add tenant columns silently. First establish the authoritative ownership path (for example, `TeamMembership -> Team -> Organization` and `TeamMembership -> User -> Organization`) and choose a database enforcement method.

| Child model | Relation field | Parent model | Child FK field(s) |
|---|---|---|---|
| `AIInsightObservation` | `aiInsightByAiInsightId` | `AIInsight` | `aiInsightId` |
| `AIInsightAnomaly` | `aiInsightByAiInsightId` | `AIInsight` | `aiInsightId` |
| `AIInsightAlert` | `aiInsightByAiInsightId` | `AIInsight` | `aiInsightId` |
| `RoleAssignment` | `userByUserId` | `User` | `userId` |
| `RoleAssignment` | `userByAssignedByUserId` | `User` | `assignedByUserId` |
| `RoleAssignmentScope` | `organizationUnitByOrganizationUnitId` | `OrganizationUnit` | `organizationUnitId` |
| `CustomerInvitationScope` | `customerInvitationByInvitationId` | `CustomerInvitation` | `invitationId` |
| `CustomerInvitationScope` | `organizationUnitByOrganizationUnitId` | `OrganizationUnit` | `organizationUnitId` |
| `CustomerMFAFactor` | `userByUserId` | `User` | `userId` |
| `CustomerMFARecoveryCode` | `userByUserId` | `User` | `userId` |
| `CustomerAuthSession` | `userByUserId` | `User` | `userId` |
| `AdminCoverageScope` | `adminCoverageAssignmentByCoverageAssignmentId` | `AdminCoverageAssignment` | `coverageAssignmentId` |
| `AdminCoverageScope` | `organizationUnitByOrganizationUnitId` | `OrganizationUnit` | `organizationUnitId` |
| `AdminCoveragePermission` | `adminCoverageAssignmentByCoverageAssignmentId` | `AdminCoverageAssignment` | `coverageAssignmentId` |
| `DataSourceAccessGrant` | `dataSourceByDataSourceId` | `DataSource` | `dataSourceId` |
| `DataSourceAccessGrant` | `organizationUnitByOrganizationUnitId` | `OrganizationUnit` | `organizationUnitId` |
| `DataSourceAccessGrant` | `teamByTeamId` | `Team` | `teamId` |
| `DataSourceActivationRequest` | `dataSourceByDataSourceId` | `DataSource` | `dataSourceId` |
| `DataSourceActivationRequest` | `userByRequestedByUserId` | `User` | `requestedByUserId` |
| `DataSourceActivationRequest` | `userByReviewedByUserId` | `User` | `reviewedByUserId` |
| `IngestionRun` | `dataSourceByDataSourceId` | `DataSource` | `dataSourceId` |
| `IngestionRun` | `userByStartedByUserId` | `User` | `startedByUserId` |
| `DataQualityRule` | `dataSourceByDataSourceId` | `DataSource` | `dataSourceId` |
| `DataQualityRule` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `SourceValidationRun` | `dataSourceByDataSourceId` | `DataSource` | `dataSourceId` |
| `PhysicalField` | `dataSourceByDataSourceId` | `DataSource` | `dataSourceId` |
| `FieldMapping` | `semanticVariableBySemanticVariableId` | `SemanticVariable` | `semanticVariableId` |
| `FieldMapping` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `KPIDefinitionVersion` | `kpiDefinitionByKpiDefinitionId` | `KPIDefinition` | `kpiDefinitionId` |
| `KPIFormulaVariable` | `semanticVariableBySemanticVariableId` | `SemanticVariable` | `semanticVariableId` |
| `KPITarget` | `kpiAssignmentByAssignmentId` | `KPIAssignment` | `assignmentId` |
| `KPIObservation` | `kpiAssignmentByAssignmentId` | `KPIAssignment` | `assignmentId` |
| `KPIStatus` | `kpiAssignmentByAssignmentId` | `KPIAssignment` | `assignmentId` |
| `Alert` | `kpiAssignmentByAssignmentId` | `KPIAssignment` | `assignmentId` |
| `Alert` | `userByAcknowledgedByUserId` | `User` | `acknowledgedByUserId` |
| `Alert` | `userByResolvedByUserId` | `User` | `resolvedByUserId` |
| `AlertEscalation` | `userByRecipientUserId` | `User` | `recipientUserId` |
| `AlertEscalation` | `adminCoverageAssignmentByCoverageAssignmentId` | `AdminCoverageAssignment` | `coverageAssignmentId` |
| `RootCauseRecord` | `rootCauseCategoryByCategoryId` | `RootCauseCategory` | `categoryId` |
| `RootCauseRecord` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `RootCauseRecord` | `userByUpdatedByUserId` | `User` | `updatedByUserId` |
| `FollowUpRecord` | `userByUpdatedByUserId` | `User` | `updatedByUserId` |
| `Comment` | `userByAuthorUserId` | `User` | `authorUserId` |
| `Comment` | `teamActivityByTeamActivityId` | `TeamActivity` | `teamActivityId` |
| `Evidence` | `userByUploadedByUserId` | `User` | `uploadedByUserId` |
| `Evidence` | `teamActivityByTeamActivityId` | `TeamActivity` | `teamActivityId` |
| `Notification` | `userByRecipientUserId` | `User` | `recipientUserId` |
| `TeamLeaderAssignment` | `teamByTeamId` | `Team` | `teamId` |
| `TeamLeaderAssignment` | `userByTeamLeaderUserId` | `User` | `teamLeaderUserId` |
| `TeamLeaderAssignment` | `userByAssignedByUserId` | `User` | `assignedByUserId` |
| `TeamMembership` | `teamByTeamId` | `Team` | `teamId` |
| `TeamMembership` | `userByMemberUserId` | `User` | `memberUserId` |
| `TeamMembership` | `userByCreatedByUserId` | `User` | `createdByUserId` |
| `TransferRequest` | `userByMemberUserId` | `User` | `memberUserId` |
| `TransferRequest` | `teamBySourceTeamId` | `Team` | `sourceTeamId` |
| `TransferRequest` | `teamByDestinationTeamId` | `Team` | `destinationTeamId` |
| `TransferRequest` | `userByRequesterUserId` | `User` | `requesterUserId` |
| `TransferRequest` | `userByDecidedByUserId` | `User` | `decidedByUserId` |
| `SupportTicketMessage` | `userByAuthorUserId` | `User` | `authorUserId` |
| `RecoveryCase` | `userByTargetUserId` | `User` | `targetUserId` |
| `RecoveryCase` | `userByApprovedByCustomerSuperAdminUserId` | `User` | `approvedByCustomerSuperAdminUserId` |

## 5. Tenant-key-only relation

| Child model | Relation field | Parent model | Existing key |
|---|---|---|---|
| `SupportTicket` | `userByCreatedByUserId` | `User` | `tenantId` |

For `SupportTicket -> User`, validate that the creator's `User.organizationId` resolves through `Organization.tenantId` to the same `SupportTicket.tenantId`. Do not infer equality between a tenant UUID and an organization UUID.

## 6. Recommended enforcement strategy — requires approval

1. **Keep backend authorization mandatory.** Every query and mutation must derive tenant/organization context from the authenticated principal and enforce Role + Scope + Permission. Never trust an `organizationId`, `tenantId`, Team ID, or Unit ID supplied only by the client.
2. **Use composite foreign keys where the child already stores `organizationId`.** Add candidate unique keys `(id, organizationId)` to the relevant parent models and migrate the applicable relations to composite references. Validate nullable actor/target references and relation optionality carefully.
3. **For child tables without a tenant key, prefer transaction-safe PostgreSQL constraint triggers or carefully designed service checks plus database-side enforcement for critical ownership links.** The trigger must derive organization identity through the complete parent chain and reject cross-organization insert/update. Do not use an unreviewed generic trigger.
4. **Do not add `organizationId`/`tenantId` columns to the ERD-derived child tables without an explicit approved design decision.** Denormalized tenant keys may help composite FKs, but add model and migration complexity and must be reconciled with the canonical ERD.
5. **Do not add Row-Level Security as a shortcut** unless its transaction/session context, connection-pool behavior, policies, bypass roles and integration tests are designed and approved. RLS is not currently an approved baseline requirement.

## 7. Minimum negative-test matrix before migration approval

| Test | Expected result |
|---|---|
| Team A references OrganizationUnit B | Reject |
| OrganizationUnit A references parent unit B | Reject |
| KPIAssignment A references KPI definition/target/user B | Reject |
| DataSource A has creator/activator from Organization B | Reject |
| TeamMembership links Team A to User B | Reject |
| TeamLeaderAssignment links Team A to Team Leader B | Reject |
| DataSourceAccessGrant combines source A with Unit/Team B | Reject |
| Alert A references acknowledgement/resolution actor B | Reject |
| Comment/Evidence for tenant A references a TeamActivity/actor B | Reject |
| SupportTicket tenant A has creator from tenant B | Reject |
| Valid same-organization links across all these paths | Allow |

Each test must run against a disposable PostgreSQL database with two Organizations/Tenants and users, units, teams, sources, KPI assignments and alerts in both.

## 8. Decisions needed before physical-schema implementation

- Approve composite FKs for existing `organizationId` child rows.
- For rows without tenant key, approve trigger-based database consistency checks or explicitly approve selected denormalized tenant-key columns after ERD impact analysis.
- Confirm exact ownership paths for RoleAssignment/scopes, data-source access, KPI observation/status/alert chains, member evidence/comments, transfers, recovery and support records.
- Define whether all critical cross-tenant actor references must be DB-trigger enforced in addition to service-layer checks.

## 9. Explicit non-actions

- No Prisma model was changed by this review.
- No new tenant columns were added.
- No candidate SQL was executed.
- No migration was generated or applied.
- No canonical ERD or closed project decision group was reopened.

**Next gate:** Team review of this report and approval of the enforcement approach. Only then implement selected composite relations/trigger SQL and test on the disposable local PostgreSQL database.

## 10. Post-PR #22 and local-validation status — 19 November 2026

PR #22 was merged to main at commit 11a6860. The merged schema includes:
- Composite unique keys (id, organizationId) on User, Team, KPIDefinition and OrganizationUnit.
- 24 organization-scoped composite relation fields across 13 child models.
- No additional tenant columns.

The local Prisma 7.10.1 commands format, validate and generate passed in a contributor-reported environment on 19 November 2026. This verifies Prisma schema/toolchain compatibility in that local environment; it does not verify SQL constraint installation or runtime tenant isolation.

The static inventory in this report remains:
- 86 relation edges to parents with organizationId.
- 24 relation edges where the child already carries organizationId; these are represented as composite relation fields after PR #22.
- 61 relation edges whose child has neither organizationId nor tenantId; their ownership-chain consistency still requires an approved database-side strategy.
- 1 SupportTicket creator relation where the child carries tenantId but not organizationId; creator ownership must be checked by resolving User.organizationId to Organization.tenantId. Tenant UUID and Organization UUID must not be assumed equal.

The remaining 61 ownership-chain edges and SupportTicket rule have not been implemented or tested in PostgreSQL. The review's proposed enforcement options still require team/affected-owner review; do not add tenant columns, generic triggers or RLS without explicit design approval.

No initial migration has been generated or applied. The project owner reports an existing local database named nuweraa, but its tables, data and migration state have not yet been inspected. Any first migration replay must use a separate disposable database until the existing database is classified.

## 11. AuditEvent actor-domain and scope decision addendum

The prior AuditEvent finding is now clarified by the user-confirmed [v1.6.1 AuditEvent decision addendum](AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md). The existing fields are sufficient; no additional tenant column or actor model is required.

The clarified rules require:
- CUSTOMER: actorUserId, organizationId and tenantId all present and mutually consistent.
- PLATFORM: actorPlatformOperatorId required; global events have tenantId/organizationId both NULL; tenant-specific events have both populated and consistent.
- SYSTEM: systemActorKey required; actorUserId optional only as initiating-user context and only with matching organization/tenant context; global events have actorUserId/tenantId/organizationId NULL.
- Actor-domain identity exclusivity, with the explicit SYSTEM initiating-user exception.
- Hybrid database/backend enforcement and restricted deletion of referenced actor identities.

**Important:** the existing nullable composite User relation does not alone prove the conditional User-to-Organization match when one FK component is NULL under PostgreSQL MATCH SIMPLE semantics. The selected AuditEvent-specific trigger/backend checks must cover this case.

This closes the design-choice gap for AuditEvent actor/scope semantics only. It does not close implementation/release gates. CHECK/FK/trigger SQL, backend authorization, generated SQL inspection and disposable-PostgreSQL positive/negative tests remain pending. Do not run candidate SQL or migrations against the existing `nuweraa` database.
