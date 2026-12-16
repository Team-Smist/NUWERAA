# NUWERAA v1.7 Execution Addendum — Database First, Authentication Gate, Five Interfaces

**Package revision:** v1.7  
**Snapshot:** 06 December 2026  
**Target:** 02 January 2027  
**Purpose:** Update work allocation, sequencing, integration and roadmap without replacing the approved product baseline.

## 1. What v1.7 changes

v1.7 changes the execution model and work distribution only:

- Member 01 is the sole implementation owner for all database-definition and database-change artifacts.
- Member 02 is the shared Authentication & Authorization implementation owner for both customer and platform identity domains.
- The Database Handover Gate and Authentication Handover Gate must both be accepted before the five role-based interface workstreams enter full database-dependent delivery.
- After those gates, the five members own five integrated interface workstreams: Customer Super Admin, Customer Admin, Customer Team Leader, Customer Member and Control Console.
- Existing domain accountability remains with its approved owner. Interface ownership does not transfer domain authority or grant new role permissions.
- Work is delivered as small UI → API → persistence → authorization → tests → browser-verification vertical slices in the existing monorepo.

## 2. What v1.7 does not change

This addendum does not:

- Reopen the 15 closed Version 1.2 decision groups.
- Change the approved v1.5 canonical ERD or canonical Prisma model.
- Merge customer `User` and platform `PlatformOperator`.
- Change approved role powers, scope rules, lifecycle states, KPI truth or Alert transitions.
- Authorize a schema change, migration, destructive DB command, or live provider integration.
- Create five frontend apps, five APIs, separate databases or migration streams.
- Treat a PR, green CI, static screen or mocked endpoint as a completed feature.

## 3. Two mandatory handover gates

### Database Handover Gate — accountable owner: Member 01

Requires current schema/ERD reconciliation, approved ownership/invariant decisions, reviewed schema blockers, one canonical Prisma schema and migration history, disposable PostgreSQL replay, same-tenant positive and cross-tenant negative tests, validation/generation results and accepted handover evidence.

### Authentication Handover Gate — accountable owner: Member 02

Requires separate customer/platform authentication, login/logout and credential lifecycle, MFA, session lifecycle, server-derived actor/tenant/scope context, Role + Scope + Permission enforcement with default deny, positive/negative authorization tests, audit integration, browser verification and accepted handover evidence.

No database-dependent role interface is considered started as an accepted vertical slice until both gates are accepted. Bounded pure logic, contracts, test fixtures and isolated UI exploration may continue, but must be labelled accurately.

## 4. Five interface workstreams after the gates

| Member | Interface | Existing domain accountability |
|---|---|---|
| 01 | Customer Super Admin | Tenant/organization foundation and exclusive database implementation |
| 02 | Customer Admin | Shared AuthN/AuthZ; data sources, semantic mapping, data quality and source support |
| 03 | Customer Team Leader | KPI engine, KPI lifecycle, dashboards, subscription/billing facts |
| 04 | Customer Member | Alerts, root cause/follow-up, reports/exports and audit conventions/views |
| 05 | Control Console | AI adapter, platform operations, health/incident operations |

The Customer Super Admin interface is not the Platform Super Admin identity. Customer Super Admin is a customer `User`; Control Console operators authenticate as `PlatformOperator`.

## 5. Work status

- Not Started — no implementation evidence.
- In Progress — implementation exists; acceptance criteria not met.
- Code Complete — committed implementation; integration/runtime proof remains.
- Verified — required automated and runtime checks passed with evidence.
- Demo Ready — integrated browser workflow passed in a repeatable environment.
- Blocked — dependency prevents progress; owner, impact, next action and due date recorded.

## 6. Source precedence

Approved product requirements, canonical model and closed decisions remain authoritative. This execution addendum governs the sequencing and ownership allocation only where it explicitly changes the prior execution process. Where it does not expressly change a requirement, the approved source remains controlling.
