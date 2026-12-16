# Execution Charter — Working Software First (v1.7)

## 1. Mission

Deliver by **02 January 2027** an integrated, demonstrable NUWERAA MVP that proves critical workflows through real browser UI, backend APIs, persistence, server-side authorization and automated tests. The goal is an MVP demonstration, not a claim of full production readiness.

## 2. v1.7 execution sequence

### Phase A — foundations

- Member 01: sole implementation owner for all database-definition/database-change artifacts.
- Member 02: shared Authentication & Authorization implementation owner for customer `User` and platform `PlatformOperator`.
- Member 01 and Member 02 agree contracts and work in parallel where safe.
- Members 03–05 continue bounded pure logic, contract, fixture and review work.
- Database Handover Gate and Authentication Handover Gate must both be accepted before full database-dependent role-interface work.

### Phase B — five interface workstreams

After both gates:

| Member | Interface | Domain accountability |
|---|---|---|
| 01 | Customer Super Admin | Tenant/organization; sole database owner |
| 02 | Customer Admin | AuthN/AuthZ; data source/semantic mapping/quality/support |
| 03 | Customer Team Leader | KPI and subscription/billing |
| 04 | Customer Member | Alerts/follow-up/reports/audit |
| 05 | Control Console | AI adapter/platform operations |

All five workstreams use existing apps/packages/API/database. Interface ownership does not transfer domain authority.

## 3. Execution principles

1. Working software is the primary output.
2. Deliver vertical slices: UI → real API → domain logic → persistence → server authorization → tests → browser verification.
3. Mocks are allowed only for isolated UI development and must be labelled; they never satisfy feature acceptance.
4. Use existing monorepo: Customer Web, Control Console, NestJS modular-monolith API, shared packages, one Prisma schema and one PostgreSQL migration stream.
5. Security is part of every slice: MFA, default-deny Role + Scope + Permission, server-derived actor/tenant/scope, tenant isolation and audit.
6. Preserve approved canonical decisions and role powers.
7. Member 01 alone implements database-definition artifacts; other members submit change requests.
8. Preserve the existing `nuweraa` database; use disposable PostgreSQL for replay/integration.
9. Evidence determines status; a PR merge or green CI alone is not feature completion.
10. Integrate continuously; run the integrated app at least every two days.

## 4. Definition of Done

A feature is Done only when applicable items are true:

- [ ] Acceptance criteria trace to approved requirements.
- [ ] Code is committed in a reviewed PR and merged under repository policy.
- [ ] UI uses real API; no hidden mock path.
- [ ] Data persists through the approved schema/database path.
- [ ] Server-side authorization and tenant isolation are enforced.
- [ ] Positive and negative tests pass.
- [ ] Typecheck/build and relevant CI pass with recorded output.
- [ ] Browser workflow verified in integrated application.
- [ ] Audit, masking, lifecycle and error behavior covered where applicable.
- [ ] Limitations and operational setup documented.

Statuses: Not Started, In Progress, Code Complete, Verified, Demo Ready, Blocked.

## 5. Handover gates

### Database Handover Gate — Member 01
Canonical ERD/schema reconciliation, reviewed ownership/invariants, approved blockers, one schema/migration history, disposable replay, positive/negative tenant tests, actual command evidence and authorized acceptance.

### Authentication Handover Gate — Member 02
Separate customer/platform identity flows, real credential/MFA/session lifecycle, server-derived actor/tenant/scope, backend R+S+P default deny, positive/negative tests, audit integration, browser verification and authorized acceptance.

Neither gate is closed by an open issue, merged documentation, a compile-time contract or a passing unrelated CI job.

## 6. Daily operating cadence

- Start of day: refresh main/PR/CI; each owner names one demonstrable outcome.
- During day: resolve shared-contract blockers immediately; integrate small PRs.
- End of day: report status, evidence, blocker owner/impact/next action/due date.
- At least every two days: integrated app and critical browser smoke path.
- Weekly: five-interface working-software review.
- Final 3 days: feature freeze except release-blocking fixes.

## 7. Release decision

On 02 January report one of: **MVP Demonstration Ready**, **Demonstration Ready with Explicit Limitations**, or **Not Ready**. Never call production-ready unless applicable production gates, operational controls, security tests, backup/restore and external-provider evidence are verified.
