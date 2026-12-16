# Release Gates Checklist — Package Snapshot

> **Snapshot date:** 19 November 2026  
> **Source commit:** `75b686815e742a65d5e516df9c5057ab2fa557bf`
>
> Checked boxes record evidence available when this package was prepared. They are not a live release dashboard and may become stale. Re-check the latest main commit, CI run, tests and gate owner evidence before treating a gate as currently satisfied. A checked scaffold item does not mean the full product or production release is ready.

## Shared workspace baseline (initial scaffold)

- [x] Root workspace/package scripts merged.
- [x] NestJS API shell merged.
- [x] Customer Web shell merged.
- [x] Control Console shell merged.
- [x] Shared compile-time contracts merged.
- [x] CI install/Prisma validation/typecheck/build/test pipeline merged and passed.
- [x] Three shared-contract smoke tests passed.
- [x] Local API liveness and both frontend starter screens verified by contributor screenshots.

## Phase 2 — database foundation (OPEN)

- [ ] Review/disposition candidate composite unique/check invariants.
- [ ] Approve ownership-chain enforcement for remaining 61 edges.
- [ ] Approve SupportTicket creator/tenant consistency strategy.
- [ ] Approve AuditEvent actor-domain/tenant/organization consistency strategy.
- [ ] Generate initial migration from reviewed canonical schema.
- [ ] Replay migration on disposable PostgreSQL DB.
- [ ] Verify generated FKs, unique constraints, CHECKs and indexes.
- [ ] Same-tenant positive DB tests.
- [ ] Cross-tenant negative DB tests.

## Phase 3 — security and tenancy (OPEN; Member 01 accountable)

- [ ] Customer/platform auth domains separated at runtime.
- [ ] Secure bootstrap, invitations and password activation.
- [ ] TOTP MFA and one-time recovery codes; no plaintext secrets.
- [ ] Session creation/revocation and audited recovery.
- [ ] Server-derived actor/tenant context.
- [ ] Backend/query Role + Scope + Permission guards, default deny.
- [ ] OrganizationUnit child-scope and Team scope tests.
- [ ] Tenant lifecycle transition guards; DEACTIVATED terminal.
- [ ] Suspended tenant read-only/masking restrictions across endpoints/jobs/exports/evidence/AI.
- [ ] IDOR/BOLA and tenant-spoofing negative tests.

## Phase 4 — domain implementation and integration (NOT YET UNBLOCKED FOR DB-DEPENDENT WORK)

- [ ] M02 data source, semantic mapping, quality, support workflow.
- [ ] M03 KPI formula parser/evaluator, KPI engine, dashboards, billing.
- [ ] M04 alerts, root cause/follow-up, notification, reports/export/audit.
- [ ] M05 AI adapter and platform operations.
- [ ] Integration of every domain against shared actor/tenant/auth contracts and canonical schema.

## Phase 5 — release assurance (OPEN)

- [ ] Full UML compile/render and visual check for 42 source diagrams and changes.
- [ ] Integration, API, security, performance and E2E tests.
- [ ] Worker/scheduler reliability/retry and readiness probes.
- [ ] Backup/restore and operational runbook.
- [ ] Provider-specific payment, mail and storage integration evidence.
- [ ] Supervisor/team approval evidence stored if required for formal sign-off.
