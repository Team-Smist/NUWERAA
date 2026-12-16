# Remaining 27-Day Delivery Roadmap — 07 December 2026 to 02 January 2027

**Target:** 02 January 2027  
**Planning snapshot:** 06 December 2026  
**Remaining window:** 27 calendar days, 07 Dec–02 Jan inclusive.

> This is an aggressive recovery plan, not a promise that all scope will fit. The Database and Authentication Handover Gates remain mandatory. If either gate slips, database-dependent interface delivery does not bypass it; the team must narrow demonstrable breadth and disclose limitations.

## Roadmap overview

| Window | Phase / integrated outcome | Primary owners | Required proof |
|---|---|---|---|
| 06 Dec | Baseline reset | Team Lead + all | Latest main/PR/CI/status snapshot captured; work allocation reconciled |
| 07–10 Dec | Phase A1: Database closure | M01; M02–M05 provide requirements | Schema/ERD and ownership review; PR #69 disposition; disposable PostgreSQL evidence; migration readiness decision |
| 07–12 Dec | Phase A2: AuthN/AuthZ implementation | M02 with M01; M04 audit input; M05 platform consumer | Customer/platform separation, MFA/session, server-derived context, default-deny R+S+P and security tests |
| 08–10 Dec | Contract and PR cleanup in parallel | All members | #45 reconciled; #37 review corrections; #40 fresh review/CI; #48 review/merge decision; no duplicate implementations |
| 11–13 Dec | Handover Gate review | M01 + M02; authorized reviewer | Database Gate and Auth Gate each accepted or explicitly BLOCKED with owner/impact/next action/due date |
| 14–18 Dec | Phase B first five role-interface vertical slices | M01–M05 | One real browser-visible workflow per interface where gates allow; real API/persistence/auth/tests |
| 19–23 Dec | Cross-domain end-to-end integration | M02 + M03 + M04; M01/M05 support | Source → semantic mapping → KPI → Team Leader/Member views; KPIBreach → Alert → follow-up; tenant/organization operations |
| 24–27 Dec | Control, audit and operational completion | M04 + M05; all domain owners | Audit inspection, notifications, scoped exports/evidence, worker/scheduler readiness, safe AI advisory |
| 28–30 Dec | Security and integration hardening | All; Team Lead coordinates | Cross-tenant negative tests, role/scope tests, MFA, lifecycle, concurrency, idempotency, disposable DB integration and browser regression |
| 31 Dec–01 Jan | Release freeze and rehearsal | All | Fresh setup, deployment rehearsal, backup/restore evidence where feasible, scripted browser walkthrough and limitations |
| 02 Jan | Final demonstration | Team Lead + all | Decision: MVP Demonstration Ready / Demonstration Ready with Explicit Limitations / Not Ready |

## Member-level milestones

### Member 01 — Database → Customer Super Admin
- 07–10 Dec: database review, approved blocker disposition, disposable replay/test evidence.
- 11–13 Dec: obtain Database Handover Gate acceptance.
- 14–18 Dec: Customer Super Admin tenant/organization vertical slice, only after both gates.
- 19–30 Dec: integration, tenant lifecycle/security tests, cross-role support and database change requests.

### Member 02 — AuthN/AuthZ → Customer Admin + data-source domain
- 07–12 Dec: shared customer/platform AuthN/AuthZ, MFA, sessions, actor context and R+S+P.
- By 08 Dec: reconcile #45 so M02 owns shared AuthN/AuthZ and M05 consumes the platform contract.
- 11–13 Dec: obtain Authentication Handover Gate acceptance.
- 14–18 Dec: Customer Admin first vertical slice; connect data-source work only through approved contracts.
- 19–27 Dec: Issue #50 operational source runtime, semantic mapping/quality and Admin workflow.
- Capacity risk is explicit: M02 owns both shared authentication and data-source domain. The project owner must approve any reassignment; do not silently drop either responsibility.

### Member 03 — KPI domain → Customer Team Leader
- 07–13 Dec: audit PR #36 against canonical KPI rules; complete API contract/test design for #46.
- 14–18 Dec: Team Leader KPI overview and scoped view using real API/persistence if gates are accepted.
- 19–23 Dec: integrate M02 semantic data and KPI evaluation; persist observations/statuses/breaches.
- 24–30 Dec: subscription facts, dashboard states, retry/idempotency and browser/security verification. Live PayHere only if approved configuration/provider evidence is available.

### Member 04 — Alert/audit domain → Customer Member
- 07–10 Dec: address PR #37 review findings; progress PR #48 through review/required CI; agree audit transaction boundary.
- 11–13 Dec: align with M01 DB gate and M02 actor context.
- 14–18 Dec: Member alert/personal KPI view slice after gates.
- 19–27 Dec: alert API persistence, mandatory follow-up, audit, notification/escalation, reports/exports.
- 28–30 Dec: concurrency, scope, masking, expiry and browser verification.

### Member 05 — AI/platform operations → Control Console
- 07–10 Dec: reconcile #39/#42/#71 scope and branch state; agree worker/scheduler health contracts; consume M02 auth contract.
- 11–13 Dec: confirm Control Console auth integration and platform role scopes.
- 14–18 Dec: platform operator Control Console slice after gates.
- 19–27 Dec: tenant operations, health/incident actions, worker/scheduler readiness, AI advisory safe fallback.
- 28–30 Dec: operations/security/browser verification.

## Critical path

1. Member 01 database handover.
2. Member 02 Authentication Handover.
3. Tenant/actor/permission contracts consumed by all interfaces.
4. Member 02 source + semantic mapping → Member 03 KPI.
5. Member 03 KPIBreach → Member 04 Alert/follow-up.
6. Member 05 Control Console uses Member 02 platform auth and Member 01 tenant services.
7. Full integrated E2E, security and browser acceptance.

## Gate slip / recovery rule

If either handover gate is not accepted by 13 December:

- Do not start protected database-dependent interface operations.
- Continue only bounded UI exploration (clearly labelled non-acceptance), pure logic, contracts, test fixtures and review fixes.
- Team Lead and project owner re-plan within 24 hours.
- Prioritize a narrow secure end-to-end slice; defer breadth explicitly.
- Never remove MFA, default-deny authorization, tenant isolation, audit, deterministic KPI truth, NO_DATA/STALE distinction or mandatory alert controls to protect the date.

## Scope priority

**Must protect:** both identity domains and MFA; server-side R+S+P/default deny; tenant isolation; one real tenant/customer workflow; one real source-to-KPI path; role-scoped dashboard; Alert acknowledgement/resolution prerequisites; audit evidence; integrated browser verification.

**May narrow only with explicit limitations:** connector breadth, dashboard widget breadth, advanced analytics, AI anomaly breadth, asynchronous export scale, live PayHere activation when external setup is unavailable, advanced operational automation.

**Never cut:** security, data-integrity, audit and approved lifecycle requirements.

## Daily control rule

Every day must produce a verifiable code/test/runtime increment or a documented blocker resolution. Missed acceptance criteria require cause, owner, impact, recovery action and due date. Never relabel incomplete work as complete.


## Explicit 15-demo roadmap mapping

The detailed build guides are in `11_FIFTEEN_MVP_DEMOS/README_15_DEMO_BUILD_GUIDES.md`.

| Roadmap window | Demo outcomes |
|---|---|
| 07–13 Dec — foundations and handover | Demo 01 shell/health; Demo 02 customer identity/MFA; Demo 03 platform identity/MFA; foundation contracts and gate evidence |
| 14–18 Dec — first role workflows | Demo 04 tenant onboarding; Demo 05 invitations/team membership; Demo 06 source registration; Demo 14 initial Control Console operations slice |
| 19–23 Dec — data-to-KPI vertical slice | Demo 07 upload/quality; Demo 08 semantic mapping; Demo 09 deterministic KPI; Demo 10 role/scope dashboard; Demo 11 alert creation/acknowledgement |
| 24–27 Dec — follow-up and evidence | Demo 12 mandatory follow-up/resolution; Demo 13 reports/audit evidence; complete Demo 14 health/incident operations |
| 28 Dec–02 Jan — integrated acceptance | Demo 15 end-to-end MVP; security regression, browser verification, release rehearsal and limitations |

This mapping is an intended sequence, not permission to bypass the handover gates. If either foundation gate slips, protected data-dependent demos remain blocked or clearly labelled prototype-only until the gate is accepted.
