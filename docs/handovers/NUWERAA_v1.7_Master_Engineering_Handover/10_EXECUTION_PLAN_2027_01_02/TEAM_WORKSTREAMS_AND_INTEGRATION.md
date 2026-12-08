# Team Workstreams and Integration Rules — v1.7

## 1. Phase A — foundation ownership

| Member | Phase A responsibility | Exclusive boundary |
|---|---|---|
| 01 | Entire database-definition implementation; tenant/organization foundation | Sole implementation owner of canonical Prisma schema, DB constraints/indexes/invariants, migrations, shared DB fixtures and DB test infrastructure |
| 02 | Shared Authentication & Authorization for customer and platform identity domains | Sole implementation owner of shared AuthN/AuthZ, MFA/session lifecycle, trusted actor context and R+S+P integration |
| 03 | KPI domain pure logic, canonical verification and API contract preparation | Does not edit DB definitions; does not own Alert lifecycle |
| 04 | Alert lifecycle foundation/review, audit conventions and contract/test preparation | Does not edit DB definitions or create competing auth/audit services |
| 05 | AI adapter foundation, Control Console shell/operations contract, worker/scheduler design | Consumes M02 platform auth; does not create duplicate auth or DB artifacts |

Member 01 and Member 02 must agree persistence and actor contracts before dependent implementation. Member 01 implements any approved DB change requested by Member 02.

## 2. Phase B — five interface workstreams (after both gates)

| Member | Interface | UI surface | Retained domain |
|---|---|---|---|
| 01 | Customer Super Admin | Existing `apps/customer-web` | Tenant/organization; database owner |
| 02 | Customer Admin | Existing `apps/customer-web` | AuthN/AuthZ; data sources/semantic mapping/quality/support |
| 03 | Customer Team Leader | Existing `apps/customer-web` | KPI engine/dashboard/subscription facts |
| 04 | Customer Member | Existing `apps/customer-web` | Alerts/follow-up/reports/audit conventions |
| 05 | Control Console | Existing `apps/control-console` | AI adapter/platform operations |

A role interface owner is responsible for screens, navigation, client integration, interface-specific orchestration, validation/error/loading/empty states, accessibility, tests and browser evidence. The authoritative domain owner retains business rules and service contract ownership.

## 3. Integration dependencies

- M01 database → all members.
- M02 AuthN/AuthZ → all protected customer/platform operations.
- M01 tenant/organization services → M02–M05.
- M02 source/semantic layer → M03 KPI.
- M03 KPIBreach → M04 Alert workflow.
- M04 audit convention/views → all; each domain emits its own audit facts.
- M02 platform identity → M05 Control Console.
- M05 worker/scheduler → M03 evaluation and M04 escalation/notifications.
- M03 subscription facts ↔ M01 tenant lifecycle; lifecycle state remains M01.

## 4. Contract-first integration checklist

- [ ] Producer, consumer and authoritative owner identified.
- [ ] Exact TypeScript type/interface and import path.
- [ ] API method/path, DTOs, validation and error semantics.
- [ ] Auth domain and server-derived actor/tenant/scope context.
- [ ] Required Role + Scope + Permission and default-deny behavior.
- [ ] Tenant/organization ownership invariant.
- [ ] Audit event and transaction boundary.
- [ ] Positive/negative fixtures and tests.
- [ ] Compatibility and merge order.
- [ ] Browser acceptance scenario.

## 5. Merge and integration policy

- Use one coherent branch per reviewable slice.
- Merge only through reviewed PRs and required CI.
- No database-definition edits by Members 02–05; route requests to Member 01.
- Do not merge schema-dependent code before schema review and disposable DB verification.
- Run integrated application at least every two days.
- Keep PRs short-lived; do not wait until all five interfaces are complete.
- Every merged feature enters the integrated browser smoke suite.

## 6. Evidence requirement

Each increment records changed paths, commit/PR, commands actually run, pass/fail output, database/environment identity, browser evidence, limitations and next owner/action. A merged PR or green CI alone is not completion.
