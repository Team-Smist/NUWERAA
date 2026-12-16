# NUWERAA Database-First, Five-Interface Engineering Operating Model

**Decision authority:** Explicit project-owner directions recorded 3 and 6 December 2026  
**Status:** Submitted for repository review; effective as the team operating procedure when merged  
**Target:** Integrated, demonstrable MVP by 2 January 2027, subject to the approved release gates  
**Applies to:** All five members, the existing monorepo, the Customer Web, Control Console, NestJS API, shared packages and canonical PostgreSQL/Prisma data model

## 1. Purpose and controlling principles

This document records the project-owner-directed delivery sequence and work allocation:

1. Member 01 is the **sole implementation owner for the entire database**.
2. In parallel with Member 01's database work, Member 02 owns the **shared Authentication & Authorization implementation** for the customer and platform identity domains, using agreed contracts with Member 01.
3. Member 01 and Member 02 complete their respective foundations and pass the database and authentication handover gates.
4. After both gates are accepted, all five members work in parallel on five assigned user-facing systems:
   - Member 01 — Customer Platform Super Admin
   - Member 02 — Customer Platform Admin
   - Member 03 — Customer Platform Team Leader
   - Member 04 — Customer Platform Member
   - Member 05 — Control Console
5. The five workstreams are integrated continuously into one NUWERAA product and demonstrated through working browser-visible features throughout development.

This is an ownership and delivery-process decision. It does **not** replace or weaken the approved v1.2/v1.3/v1.4 requirements, v1.5 canonical ERD, Version 1.2 architecture decisions, security controls, current canonical model, existing monorepo or MVP release gates.

> **Role Mapping Clarification (`2026-12-16`):** Per [Official Role Mapping](../governance/ROLE_MAPPING_MEMBER_01_TEAM_LEADER_PROJECT_OWNER.md), **Member 01**, **Team Leader**, and **Project Owner** are three distinct responsibilities held by the **same individual**, and **NUWERAA has no separate Project Sponsor role**. Members 02–05 retain their bounded technical ownership, and GitHub repository administration, Ring-0 controls, and independent review/security approval authorities remain separate.

## 2. Non-negotiable architecture boundaries

- Continue using the existing monorepo and applications. The four customer roles are role-specific experiences within the existing Customer Web; Control Console remains the separate existing platform application. Do not create five duplicate frontend applications.
- Continue using the existing NestJS modular-monolith API, shared packages, one canonical Prisma schema and one ordered PostgreSQL migration history. Do not create separate APIs, schemas, databases or migration histories for each member.
- Customer `User` identity and platform `PlatformOperator` identity remain separate security domains. Customer Super Admin is not a platform operator. Control Console access uses the approved platform identity domain.
- Enforce server-derived actor and tenant context, Role + Scope + Permission, default deny, MFA, tenant isolation and audit requirements on the server. Never trust caller-supplied tenant IDs, roles, permissions or scopes.
- AI remains advisory and has no unapproved authority to execute business actions or alter KPI truth.
- Preserve approved domain semantics, lifecycle states, audit invariants and change-control decisions.

## 3. Phase A — Member 01 exclusively owns database engineering

### 3.1 Exclusive database implementation ownership

Member 01 is the single accountable and authorized implementation owner for all database-definition and database-change artifacts across NUWERAA, including:

- Canonical logical-to-physical database implementation and reconciliation against the approved ERD.
- The sole `prisma/schema.prisma` and all model, enum, relation and mapping changes.
- Database constraints, indexes, composite foreign keys and approved database-level invariants.
- The sole ordered Prisma migration history and migration generation/application procedure.
- Database seed/fixture mechanisms that are part of the shared database foundation.
- Database integrity, ownership-chain and tenant-isolation enforcement implementation.
- Database validation, migration replay, database-specific test infrastructure and database documentation.
- Review and disposition of all requests that require a database schema, constraint, index, SQL invariant, seed or migration change.

**No other member owns, independently edits, generates, applies or merges database-definition changes.** Members 02–05 must not directly modify the Prisma schema, migration directories, database invariant SQL, shared database seed scripts or other database-definition artifacts. They submit a documented change request to Member 01.

This exclusive ownership is about implementation authority. It does not mean that other members cannot use the database through approved application services, Prisma Client access inside their authorized backend code, or approved APIs. They may write application-level tests that exercise persistence, but they may not change the database definition.

### 3.2 Requirements input and decision authority

Member 01 must collect and reconcile data requirements from Members 02–05 before declaring the database complete. Each interface/domain owner supplies the entities, fields, lifecycle needs, query patterns, ownership paths, retention/audit needs and acceptance scenarios their work requires.

Member 01 implements the database against the approved canonical ERD and decisions. Exclusive implementation ownership does not grant authority to silently redefine the canonical model, reopen closed decisions, invent new role powers, bypass security review or approve their own unresolved schema blockers. Any proposed canonical-model change follows the existing change-control and approval process, with affected owners and authorized reviewers involved.

### 3.3 Database completion and handover gate

The database phase is complete only when all applicable evidence is recorded:

- [ ] Existing live schema, migrations, open database PRs and implementation are audited; no work is duplicated or discarded.
- [ ] The canonical ERD and current Prisma schema are reconciled; outstanding discrepancies are recorded and resolved or explicitly approved as deferred.
- [ ] Identity separation, tenant/organization ownership paths, relation integrity, constraints and indexes have been reviewed.
- [ ] All required schema blockers and ownership-enforcement decisions have the required approvals.
- [ ] One canonical Prisma schema and one ordered migration history are maintained.
- [ ] Migration generation and replay are tested only against an approved disposable PostgreSQL database.
- [ ] Same-tenant positive and cross-tenant negative integrity tests pass for the covered paths.
- [ ] Prisma validation/generation and relevant database tests pass, with commands, environment and actual results recorded.
- [ ] ERD/data dictionary, schema usage guidance, migration procedure and outstanding limitations are handed over.
- [ ] The project owner/authorized reviewer accepts the database handover evidence.

**Safety restriction:** Never run destructive database commands or experimental migrations against the existing `nuweraa` database. Do not generate or apply schema migrations until the relevant schema blockers and ownership enforcement have been reviewed and approved. Use a disposable PostgreSQL database for migration replay and integration tests.

### 3.4 Member 01 transitions to Super Admin delivery

After both the database and authentication handover gates are accepted, Member 01 moves to the same parallel interface-delivery phase as the other members and owns the Customer Platform Super Admin experience. Database ownership does not disappear: Member 01 remains the sole database change owner and handles database change requests through the controlled process while implementing Super Admin features.

## 4. Phase A2 — Member 02 owns Authentication & Authorization in parallel

Member 02 is the single implementation owner for the shared Authentication & Authorization application capability. This work proceeds in parallel with Member 01's database engineering, using reviewed contracts and a dependency agreement between the two owners.

### 4.1 Authentication implementation ownership

Member 02 owns the implementation, integration and tests for:

- Customer `User` authentication and the separate platform `PlatformOperator` authentication flow.
- Login, logout, credential verification, password hashing, password change and recovery.
- MFA enrollment, challenge, verification and recovery flows.
- Session/token issuance, rotation, expiry, revocation and secure cookie/header handling as approved by the architecture.
- Account invitation, activation and authentication lifecycle integration.
- Authentication guards/strategies and the shared authorization integration points for Role + Scope + Permission enforcement.
- Default-deny behavior, server-derived actor context, authorization tests and authentication-related audit events.
- Security-focused unit, integration and end-to-end tests, documentation and handover evidence.

This assignment does not transfer database ownership to Member 02. Member 01 remains the only person authorized to implement changes to the canonical Prisma schema, migrations, constraints, indexes, SQL invariants and shared database fixtures. Member 02 specifies required persistence fields/relations and submits database change requests to Member 01; Member 01 reviews and implements approved changes through the database change-control process.

### 4.2 Parallel-work contract and security boundaries

The two owners must agree before dependent implementation on the identity model, actor claims/context, tenant/scope derivation, permission contract, MFA/session persistence requirements, audit event contract, API DTOs, error semantics and test fixtures. Member 02 may build against an agreed interface or isolated test adapter while a database dependency is pending, but must not present that adapter as completed persistence or bypass Member 01's schema ownership.

Customer `User` and platform `PlatformOperator` remain separate identity domains. Control Console authentication must use the approved platform identity domain; it must not reuse customer Super Admin identity or privileges. Tenant IDs, roles, permissions and scopes must be derived and enforced server-side, never trusted from caller input. Default deny, tenant isolation, MFA and audit requirements apply from the first implementation increment.

### 4.3 Authentication completion and handover gate

Authentication is complete only when the following evidence is reviewed and accepted:

- [ ] Customer and platform identity flows are demonstrably separate.
- [ ] Login/logout, credential lifecycle, recovery, MFA and session/token lifecycle work through the real API and approved persistence.
- [ ] Role + Scope + Permission checks are enforced server-side with default deny and server-derived actor/tenant/scope context.
- [ ] Positive authorization and negative unauthorized/cross-tenant tests pass for the covered endpoints.
- [ ] Authentication and authorization audit events are recorded through the approved audit boundary.
- [ ] Security-focused unit, integration and end-to-end tests pass; commands, environment and actual results are recorded.
- [ ] Browser verification demonstrates the real authentication flows in an approved development/staging environment.
- [ ] Threat/security review findings and known limitations are resolved or explicitly accepted by the authorized reviewer.
- [ ] Member 02 hands over contracts, integration instructions, test fixtures and operational/security notes.

The authentication gate does not permit weakening the existing production release gates. No secrets or real customer credentials may be used in demonstrations.

## 5. Phase B — Five independent full-stack interface workstreams

Each member owns the end-to-end delivery of their assigned interface experience: interface requirements traceability, screens and navigation, frontend implementation, interface-specific API integration, presentation/orchestration logic, validation and error states, accessibility/responsive behavior, automated tests, browser verification and demonstration evidence.

| Member | Assigned system | Interface delivery responsibility |
|---|---|---|
| 01 | Customer Platform — Super Admin | Super Admin journeys, tenant/organization administration screens, customer-user administration screens, role-appropriate workflows and integration with approved identity/tenant services |
| 02 | Customer Platform — Admin | Admin journeys, organization/team/user administration experiences, permitted operational configuration and integration with approved domain services |
| 03 | Customer Platform — Team Leader | Team Leader journeys, team overview, assigned-team KPI views, team workflows and scoped reporting experiences |
| 04 | Customer Platform — Member | Member journeys, personal dashboard, assigned KPI/task views, alerts/notifications and permitted personal workflows |
| 05 | Control Console | Platform-operator journeys, platform operations, tenant lifecycle operations, platform health/incident and approved AI-advisory administration experiences |

The approved role blueprints and Control Layer requirements define the exact powers and workflows. This table allocates interface delivery; it does not grant permissions or change the role model.

### 5.1 Interface ownership is not duplicate domain ownership

The existing domain work-pack boundaries remain in force unless separately changed through formal change control. In particular:

- Member 01 remains accountable for the customer identity model, tenant foundation and exclusive database implementation; Member 02 owns the Authentication & Authorization implementation described in Phase A2.
- Member 02 also retains the existing accountability for data-source, semantic-mapping, data-quality and source-support domain behavior; the project owner must explicitly review this combined workload and may adjust sequencing or capacity without weakening the authentication gate.
- Member 03 remains accountable for KPI calculation, KPI lifecycle, dashboard facts and billing/subscription domain behavior.
- Member 04 remains accountable for alert lifecycle, root-cause/follow-up, reporting/export and audit-domain conventions/views.
- Member 05 remains accountable for AI adapter and platform-operations domain behavior, coordinating the platform identity/control-layer boundary with Member 01 as already required.

An interface owner may implement its screens, client integration, interface-specific orchestration and tests. The owner of the authoritative domain service remains responsible for that domain's business rules and shared service contract. Do not copy business logic into multiple interfaces or bypass the owning domain service. Cross-owner changes require an agreed contract and review by the affected owner.

### 5.2 API and shared-contract requirements

Before a dependent interface integrates a shared operation, its producer and consumer must agree and record:

- Exact endpoint and method, request/response DTOs, validation and error semantics.
- Exported TypeScript types and package import path where shared types are used.
- Authentication actor domain and server-derived actor/tenant/scope context.
- Required Role + Scope + Permission checks and default-deny behavior.
- Tenant/organization ownership invariants and not-found/forbidden behavior.
- Audit event, transaction boundary and lifecycle effects.
- Positive and negative test fixtures, compatibility expectations and contract owner.

Use real API contracts. Mocks may support isolated UI development only when clearly labelled; they do not count as feature completion or demo acceptance.

## 6. Phase C — Independent development without blocking

After both the database handover and authentication handover gates, plus the relevant shared API/security contract gates, are accepted:

1. Each member creates a small feature branch from the latest approved `main`.
2. Each member implements their assigned interface in reviewable vertical slices.
3. Interface owners consume the canonical schema through approved application services and contracts; they do not create private schema copies or migrations.
4. If a database change is required, the requesting member opens a database change request for Member 01 with business reason, affected workflow, proposed data shape, compatibility impact and tests. Member 01 assesses it and follows the required review/approval process.
5. If a domain service change is required, the interface owner coordinates with the authoritative domain owner and agrees the contract before dependent integration.
6. Members continue independent work on unaffected screens, workflows, tests and contracts while a cross-owner dependency is being resolved. Do not invent a mock as proof that the dependency is complete.
7. Keep branches short-lived and PRs narrowly scoped. Integrate reviewed, passing changes continuously; do not wait until all five interfaces are complete.

The team must not interpret “independent systems” as five separately deployed or separately secured backends. The target is five independently owned interface workstreams integrated into the one existing NUWERAA application architecture.

## 7. Phase D — Continuous integration and integrated product verification

Integration is continuous, not a final one-time merge event.

- Merge only through reviewed PRs and required CI checks.
- Integrate small increments into the existing Customer Web, Control Console, shared packages and NestJS API.
- Run the integrated application at least every two days, as required by the execution charter.
- Maintain cross-interface smoke journeys, including customer onboarding, organization/team administration, team/member access, KPI visibility, alert handling and platform operations where in approved MVP scope.
- Verify real browser UI → real API → authorized service → approved PostgreSQL persistence.
- Verify positive and negative authorization cases, customer/platform identity separation and cross-tenant isolation.
- Record integration failures as owned blockers with impact, next action and due date.

No interface is considered integrated merely because its branch builds or its PR merges.

## 8. Phase E — Frequent working-feature demonstrations

NUWERAA must be demonstrable throughout development. Do not wait for all five interfaces to be complete.

Each member breaks their assigned interface into small, user-visible vertical slices. Examples include:

- Super Admin: sign-in/MFA flow, tenant listing, approved tenant onboarding workflow.
- Admin: user listing/invitation, team administration, permitted configuration.
- Team Leader: team overview and scoped KPI dashboard.
- Member: personal dashboard, assigned KPI view and alert acknowledgement where authorized.
- Control Console: platform-operator sign-in, tenant lifecycle view and platform health view.

These are illustrative demonstration candidates; the approved role blueprints, Control Layer requirements, current implementation and MVP scope determine actual acceptance criteria.

### Demonstration acceptance

A feature may be shown as a working feature only when:

- The browser workflow is available in the integrated application or a clearly identified review environment.
- It uses the real API and approved persistence path; no hidden mock/hardcoded acceptance path is used.
- Server-side authorization and applicable MFA, scope and tenant-isolation rules are enforced.
- Relevant positive, negative and regression tests have passed.
- The exact commit/PR, environment, commands, test results and browser evidence are recorded.
- Known limitations are stated.

Use synthetic/non-sensitive demonstration data in a disposable or approved staging environment. Never expose production secrets or customer data in screenshots or recordings.

Recommended cadence:
- Daily: each member reports the next demonstrable outcome and blockers.
- At least every two days: run the integrated application and critical browser smoke path.
- Weekly: conduct a five-interface working-software review; each owner demonstrates completed vertical slices and records gaps.
- At each accepted increment: update the feature evidence and project status; do not wait for the weekly meeting to record a verified result.

## 9. Work status and definition of done

Use the project status vocabulary consistently:

- **Not Started** — no implementation evidence.
- **In Progress** — active implementation; acceptance criteria not yet met.
- **Code Complete** — implementation committed; integration/runtime proof remains.
- **Verified** — required automated and runtime checks passed with recorded evidence.
- **Demo Ready** — integrated browser workflow passed in a repeatable environment.
- **Blocked** — progress cannot continue; record owner, impact, next action and due date.

A feature is not complete because a screen exists, an endpoint returns mocked data, a branch exists, a PR is merged or CI is green. The Definition of Done in the execution charter remains controlling.

Every implementation increment reports:
- Changed paths and commit/PR reference.
- Commands actually run and exact pass/fail outcomes.
- Database/environment used, without disclosing secrets.
- Browser/runtime evidence.
- Remaining limitations and next owner/action.

## 10. Governance, review and enforcement

- This document records the project-owner-directed operating model and must be reviewed and merged through the repository's normal PR process before it is treated as the current repository procedure.
- The project owner/authorized reviewers retain approval authority for architecture, canonical-model changes, migration gates and release acceptance.
- Member 01 is the sole database implementation owner; this does not permit bypassing review or approval gates.
- Existing domain owners retain their approved domain responsibilities; interface allocation does not silently transfer domain authority.
- Repository permissions and branch-protection/CODEOWNERS enforcement must be checked separately. This document alone does not technically prevent a collaborator with write access from editing database files.
- Existing open PRs, branches, work and commits must be audited and dispositioned individually. Do not close, discard, rewrite or reassign them merely because this operating model is adopted.
- The 2 January 2027 MVP target remains a delivery constraint, not permission to weaken security, architecture, data integrity, testing or approval requirements. If full scope cannot responsibly be completed, report the verified scope and explicit limitations.

## 11. Adoption checklist

- [ ] Project owner confirms this document as the current work-allocation decision.
- [ ] Existing open PRs, active branches and current main are mapped to the new workstreams without losing valid work.
- [ ] Member 01 accepts exclusive database implementation ownership and the database handover gate.
- [ ] Member 02 accepts Authentication & Authorization implementation ownership and the authentication handover gate.
- [ ] Member 02 submits authentication persistence requirements to Member 01; Members 03–05 submit their database requirements to Member 01; all acknowledge that they cannot independently change database-definition artifacts.
- [ ] Five interface scopes are mapped to the approved role blueprints and Control Layer requirements.
- [ ] Domain owners and interface owners agree the first shared API contracts.
- [ ] Database and authentication gates are both verified before the five role-based full-stack workstreams begin.
- [ ] Five workstreams begin short, reviewable vertical slices after the gates.
- [ ] Integrated browser demonstrations and evidence are updated continuously.

## 12. Relationship to existing source documents

Read this document together with:

- `docs/architecture/MASTER_ARCHITECTURE_BASELINE.md`
- `docs/architecture/IMPLEMENTATION_SEQUENCE.md`
- `docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md`
- `docs/database/README.md` and the canonical ERD/schema review records
- `docs/project-control/STATUS_UPDATE_RULES.md`
- `10_EXECUTION_PLAN_2027_01_02/EXECUTION_CHARTER.md`
- `10_EXECUTION_PLAN_2027_01_02/TEAM_WORKSTREAMS_AND_INTEGRATION.md`

Where this document changes the prior five-member allocation or database-editing process, this newer explicit project-owner direction governs once formally adopted. Where it does not expressly change an approved requirement, canonical model, security rule or release gate, the existing approved source remains authoritative.
