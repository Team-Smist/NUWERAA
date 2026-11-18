# NUWERAA v1.5 — Tenant Isolation Integrity Review

**Status:** Initial static review — proposal only; team/architecture approval and implementation tests pending.
**Baseline:** `main` branch `prisma/schema.prisma` (81 models), reviewed 19 November 2026.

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

These child tables already have `organizationId`, so they are candidates for a composite FK using child `(foreignKey, organizationId)` to parent `(id, organizationId)`. The referenced parent must expose a matching unique key, and the Prisma relation definitions must be updated consistently. This is a proposal, not an approved change.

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