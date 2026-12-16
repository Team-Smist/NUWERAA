# NUWERAA Database-First, Five-Interface Engineering Operating Model

**v1.7 package execution direction:** 06 December 2026  
**Target:** 02 January 2027  
**Repository reference:** [PR #74](https://github.com/Team-Smist/NUWERAA/pull/74), OPEN / not merged in the 06 Dec snapshot.

## 1. Delivery sequence

1. Member 01 exclusively implements database-definition and database-change artifacts.
2. In parallel, Member 02 implements shared Authentication & Authorization for both customer and platform identity domains, using agreed contracts and Member 01-owned persistence.
3. Database and Authentication Handover Gates are independently evidenced and accepted.
4. After both gates, all five members deliver full-stack interfaces in parallel:
   - M01 — Customer Super Admin.
   - M02 — Customer Admin.
   - M03 — Customer Team Leader.
   - M04 — Customer Member.
   - M05 — Control Console.
5. Integrate continuously into the existing NUWERAA application and demonstrate browser-visible vertical slices.

## 2. Database ownership

Member 01 is the sole implementation owner for `prisma/schema.prisma`, model/enum/relation changes, indexes, constraints, approved invariant SQL, the single Prisma migration history, shared database fixtures, database test infrastructure and database documentation.

Members 02–05 may specify requirements, write application-level tests and use approved persistence APIs, but must not independently modify database-definition artifacts. Requests go to Member 01 with rationale, data shape, ownership path, compatibility and tests. Member 01 implements only after required review/approval.

## 3. Shared AuthN/AuthZ ownership

Member 02 owns customer `User` and platform `PlatformOperator` authentication, credentials, invitations/activation, MFA, session lifecycle, server-derived actor context, Role + Scope + Permission integration, default-deny enforcement and related tests/audit integration.

Member 01 owns the database definitions and implements approved persistence changes requested by Member 02. Member 05 consumes the platform auth contract in Control Console; no duplicate platform-auth stack.

## 4. Handover gates

### Database Handover Gate

Requires canonical ERD/schema reconciliation; reviewed/approved ownership and invariant decisions; one schema and migration stream; disposable PostgreSQL migration replay; same-tenant positive and cross-tenant negative tests; database-specific test results; documented handover and authorized acceptance.

### Authentication Handover Gate

Requires separate customer/platform identity flows; real credential, MFA and session lifecycle; trusted server-derived actor/tenant/scope; backend Role + Scope + Permission with default deny; positive/negative security tests; audit integration; browser evidence; accepted handover.

Both gates are prerequisites for full database-dependent role-interface delivery. Bounded pure logic, contract and fixture work may proceed earlier but cannot be called an integrated feature.

## 5. Five interface ownership and retained domain accountability

| Member | Interface | Retained authoritative domain |
|---|---|---|
| 01 | Customer Super Admin | Tenant/organization foundation; exclusive database implementation |
| 02 | Customer Admin | Shared AuthN/AuthZ; data sources, semantic mapping, data quality, support |
| 03 | Customer Team Leader | KPI engine, KPI lifecycle, dashboard facts, subscription/billing |
| 04 | Customer Member | Alerts, follow-up, reports/exports, audit conventions/views |
| 05 | Control Console | AI adapter, platform operations, health/incident operations |

Interface ownership covers screen/navigation, frontend implementation, interface-specific orchestration, API integration, validation/error states, accessibility, tests and browser evidence. It does not transfer authoritative domain rules. A consumer must use the domain owner's approved service/contract.

## 6. Architecture boundaries

- Existing Customer Web contains the four customer role experiences.
- Existing Control Console remains the platform operator interface.
- Existing NestJS modular-monolith API and shared package are reused.
- One canonical Prisma schema and one ordered migration stream.
- Customer `User` and platform `PlatformOperator` are separate.
- Backend server-derived Role + Scope + Permission, default deny, MFA, tenant isolation and audit are mandatory.
- No client-supplied tenant/role/scope authority.
- AI remains advisory only.
- Existing `nuweraa` DB is preserved; disposable PostgreSQL only for replay/integration.

## 7. Integration cadence

- Each owner reports one demonstrable outcome daily.
- Shared contracts are agreed before dependent implementation.
- Small PRs are reviewed and merged continuously.
- Integrated application run at least every two days.
- Weekly five-interface working-software review.
- Every feature requires real UI/API/persistence/auth/tests/browser evidence before Verified/Demo Ready.
- Every blocker names owner, impact, next action and due date.

## 8. Repository adoption note

This package adopts the operating model as its v1.7 execution plan based on the project-owner-directed model recorded in PR #74. PR #74 remained open/unmerged in the 06 December snapshot; repository-level procedure and enforcement still require normal review/merge. This ZIP does not change GitHub or repository permissions.
