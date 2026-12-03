# NUWERAA — Admin Coverage Delegation Decision

**Decision ID:** NWR-OWN-002  
**Version:** 1.0  
**Decision date:** 2026-12-02  
**Authority:** Project Lead / Member 01, exercising the project-level engineering direction explicitly delegated for this work.  
**Status:** **APPROVED — DESIGN DECISIONS ONLY**  
**Applies to:** AdminCoverageAssignment, RoleAssignment, AdminCoverageScope, AdminCoveragePermission and Member 04 Alert escalation integration (OWN-038).  
**Canonical inputs:** prisma/schema.prisma, MEMBER_01_OWNERSHIP_APPROVAL_SPEC_v1.1.md, MEMBER_01_TENANT_INTEGRITY_CORRECTION_PLAN_v1.0.md, 61_OWNERSHIP_CHAIN_ENFORCEMENT_AND_TEST_SPEC.md, 156_RELATIONSHIP_OWNERSHIP_MATRIX.md and project decision NWR-OWN-001.

> This is the authoritative design disposition for NWR-OWN-002. Do not reopen it to request the same approval again. Reopen only through change control identifying the decision ID, conflicting evidence, security/data-integrity impact, compatibility/rollback plan and requested replacement.

## 1. Decision summary

Admin coverage is a temporary, least-privilege delegation from one eligible customer Admin assignment to another. It is not a transfer of identity, permanent role assignment, or independent grant of authority. A valid AdminCoverageAssignment does not itself authorize an action; the shared server-side Role + Scope + Permission evaluator must approve every use.

The existing customer User and platform PlatformOperator identity domains remain separate. This decision applies only to customer Admin coverage.

## 2. Identity and Organization invariants — APPROVED

1. absentAdminRoleAssignmentId and coveringAdminRoleAssignmentId MUST reference two distinct RoleAssignment rows. Equal IDs are invalid on create and update.
2. Each reference is resolved independently through RoleAssignment.userId → User.organizationId. The subject User's organizationId MUST equal AdminCoverageAssignment.organizationId.
3. Both referenced RoleAssignment.role values MUST equal the existing canonical CustomerRole.ADMIN. SUPER_ADMIN, TEAM_LEADER and MEMBER assignments are not eligible substitutes.
4. The creator User must belong to AdminCoverageAssignment.organizationId; the current Prisma composite relation [createdByUserId, organizationId] → User[id, organizationId] already declares this relationship.
5. The coverage Organization's Tenant is derived through Organization.tenantId. Tenant context is derived from the authenticated server principal and verified against that Organization. Never compare Tenant UUIDs directly with Organization UUIDs.
6. Both subject-Organization paths are mandatory checks. Passing one path does not imply that the other path is valid.

## 3. Lifecycle and effective-time invariants — APPROVED

1. Coverage is valid at instant t only when startsAt <= t < endsAt, revokedAt IS NULL, and its status is recognized as active by the canonical AdminCoverageAssignment lifecycle policy.
2. startsAt < endsAt is mandatory. The end instant is exclusive.
3. Both RoleAssignments must be eligible at coverage start and revalidated at every use: effectiveFrom <= t; effectiveTo IS NULL OR t < effectiveTo; role = ADMIN; and status is recognized as active by the canonical RoleAssignment lifecycle policy.
4. Revocation, expiry, role change, status change, or loss of eligibility of either RoleAssignment immediately makes subsequent coverage use ineligible. Historical coverage rows remain historical; do not rewrite history to make an expired assignment appear current.
5. The Prisma status columns are strings. This decision creates no enum, field, status token or new lifecycle. The owning lifecycle policy remains authoritative. Unknown, unsupported or ambiguous status values fail closed.
6. Validate effective-time boundaries using the authoritative server timestamp, not caller-supplied time.

## 4. Delegated scope and permission invariants — APPROVED

1. Every AdminCoverageScope.organizationUnitId must resolve to an OrganizationUnit whose organizationId equals AdminCoverageAssignment.organizationId.
2. A valid coverage record must contain at least one scope row and at least one permission row, consistent with canonical relationship cardinalities REL-041 and REL-043. Enforce completeness transactionally in the service; ordinary child FKs do not prove minimum child cardinality.
3. Delegated OrganizationUnit scope must be a subset of both the absent Admin's current effective scope and the covering Admin's current effective scope.
4. Delegated PermissionCode values must be a subset of both the absent Admin's current effective permissions and the covering Admin's current effective permissions.
5. Effective authority is the intersection of persisted coverage scope/permissions, absent Admin's current effective scope/permissions, covering Admin's current effective scope/permissions, and the requested resource/action. It can never exceed either Admin's current entitlements.
6. Re-evaluate both Admins' assignments, scopes, permissions and the coverage window at every escalation. Cached or previously approved entitlements are not sufficient after revocation or change.
7. The authorization decision is server-side, default-deny and non-enumerating. Caller-supplied tenant, organization, role, permission, scope or actor fields are never authoritative.

## 5. Enforcement allocation — APPROVED

| Invariant | Required control | Owner |
|---|---|---|
| Distinct absent/covering RoleAssignment IDs | Row-level CHECK candidate plus transactional service validation | Member 01 / schema owner |
| Each RoleAssignment subject User belongs to coverage Organization | Check both independent RoleAssignment → User → Organization paths transactionally; a narrowly scoped AdminCoverageAssignment database constraint mechanism may supplement service validation after exact SQL review | Member 01 |
| Both assignments are eligible ADMIN and active/effective | Shared server-side RoleAssignment lifecycle/authorization policy; fail closed | Member 01 |
| Coverage active, unrevoked and in its time window | Server-side check on creation and every use | Member 01 foundation; Member 04 consumer |
| Every delegated unit belongs to the coverage Organization | Transactional cross-parent validation; narrowly scoped DB enforcement where selected after SQL review | Member 01 |
| Delegated scopes/permissions do not exceed either Admin's current entitlements | Shared Role + Scope + Permission evaluator; recompute at use time | Member 01 |
| Alert escalation uses coverage only within the Alert's Organization and uses trusted authorization result | Alert escalation integration; no duplicated identity/scope authority | Member 04 |

No generic triggers, RLS, denormalized tenant columns, new schema fields, new enums, or blanket trigger framework are approved. If database-level cross-table enforcement is selected, it must be specific to AdminCoverageAssignment, reviewed against generated PostgreSQL SQL, and tested on a disposable PostgreSQL database. No SQL or migration is approved or executed by this decision.

## 6. Required acceptance tests — obligations, not claimed results

1. Two distinct ADMIN RoleAssignments with subject Users in the same Organization and effective at coverage start → accept.
2. Identical absent/covering RoleAssignment IDs → reject on create and update.
3. Absent Admin subject User from another Organization → reject.
4. Covering Admin subject User from another Organization → reject independently.
5. Either role is not ADMIN, inactive under the canonical lifecycle policy, not yet effective, or expired → reject/deny.
6. Coverage has startsAt >= endsAt, is not yet started, has ended, is revoked, or is not active under the canonical lifecycle policy → reject/deny.
7. Any delegated OrganizationUnit belongs to another Organization → reject.
8. Any delegated unit lies outside either Admin's current effective scope → deny.
9. Any delegated permission exceeds either Admin's current effective permissions or does not authorize the requested action → deny.
10. Revoke, expire or change either RoleAssignment after coverage creation → subsequent escalation denied.
11. Reassign either RoleAssignment, scope, permission, status or dates to invalid values → atomic rejection; no partial write.
12. Test exact startsAt, endsAt, effectiveFrom and effectiveTo boundaries.
13. Test concurrent revocation/reassignment against escalation; authorization must revalidate within the transaction or serialize so stale entitlements cannot be used.
14. Valid coverage permits only the action/resource inside the effective intersection and only after the shared server-side evaluator approves it.

These tests are not represented as run. Record exact command, environment, commit, CI run and observed result before marking any item VERIFIED.

## 7. Ownership and integration boundary

- Member 01: customer User/Organization/Tenant integrity; RoleAssignment subject and role lifecycle; AdminCoverageAssignment ownership; delegated scope/permission integrity; shared trusted authorization decision.
- Member 04: Alert escalation routing, recipient behavior and domain event/audit integration. Member 04 consumes the trusted authorization result and does not duplicate or override Member 01 identity/scope authority.
- Shared boundary: Alert → KPIAssignment → Organization and AdminCoverageAssignment.organizationId must resolve to the same Organization before a coverage route is considered. That equality is data integrity, not action authorization.

## 8. Approval boundary and change control

Approved decisions: Identity/Organization invariants, distinct ADMIN assignments, effective-time rules, fail-closed lifecycle handling, scope/permission intersection, ownership allocation and acceptance-test obligations above.

Not approved: Prisma schema edits, SQL execution, migration generation/application, installation of database constraints, runtime implementation, test completion, CI success, production deployment or production readiness. Those are evidence-based execution/release gates, not repeated design approvals.

This decision is subordinate to NUWERAA Version 1.2 and NWR-ENG-DEC-001. It does not change the canonical model or Member 01–05 ownership allocation. A genuine conflict with those baselines, a material security trade-off, or a destructive/irreversible action requires change control; routine implementation of the decisions above does not require another design approval.

**Final status:** **APPROVED — DESIGN DECISIONS ONLY.** Implementation and verification remain open.
