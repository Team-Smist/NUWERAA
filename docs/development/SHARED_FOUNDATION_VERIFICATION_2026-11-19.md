# NUWERAA — Shared Development Foundation Verification Record

**Verification date:** 19 November 2026  
**Repository:** Team-Smist/NUWERAA  
**Verified main commit after PR #33:** 0cf9ef887214c81f8e74e8c38894e6355a4fbe38  
**Scope:** Initial shared workspace build/CI and contributor-reported local smoke verification. This record does not claim full product, database or security completion.

## 1. Merged implementation

| Pull request | Scope | Merge commit | Result |
|---|---|---|---|
| [PR #32](https://github.com/Team-Smist/NUWERAA/pull/32) | Initial shared workspace: NestJS API shell, Customer Web, Control Console, shared TypeScript contracts, root workspace scripts, test smoke suite, local development guide and CI workflow | 9532450e9ad59f249ac6680de692f1d3a0838f14 | Merged |
| [PR #33](https://github.com/Team-Smist/NUWERAA/pull/33) | Vite development dependency optimization for the linked CommonJS shared workspace in both frontends | 0cf9ef887214c81f8e74e8c38894e6355a4fbe38 | Merged |

PR #33 addressed the blank-page runtime error reported in Chrome DevTools: the linked CommonJS packages/shared/dist/index.js module did not expose the named ESM import API_VERSION. Both Vite configurations now include optimizeDeps.include for @nuweraa/shared; the existing production build.commonjsOptions configuration is retained.

## 2. GitHub Actions evidence

Two successful CI runs were inspected:

- [PR #32 CI run #3](https://github.com/Team-Smist/NUWERAA/actions/runs/44469527129) — successful.
- [PR #33 CI run #6](https://github.com/Team-Smist/NUWERAA/actions/runs/44474159002) — successful.

The final PR #33 validation job reported all relevant steps completed successfully:

| CI step | Result |
|---|---|
| npm ci | PASS |
| npm run db:validate | PASS |
| npm run typecheck | PASS |
| npm run build | PASS |
| npm test | PASS — 3 passed, 0 failed |

The build log confirms the API, Control Console and Customer Web packages built. The tests cover shared API version, customer/platform role separation and the approved permission-code vocabulary. These are scaffold/contract smoke tests, not authentication, authorization or tenant-isolation tests.

A non-blocking GitHub Actions warning noted that actions/checkout@v4 and actions/setup-node@v4 still target Node.js 20 while the runner is forcing Node.js 24. The job nevertheless completed successfully. Review/update action versions as a separate maintenance task when compatible versions are confirmed.

## 3. Contributor-reported local smoke verification

The contributor supplied screenshots from the local Windows development environment:

- npm test completed with 3 tests passed and 0 failed.
- npm run dev:api started the NestJS application successfully and mapped GET /api/v1/health/live and GET /api/v1/health/ready.
- Browser request to http://127.0.0.1:3000/api/v1/health/live returned the JSON response with status ok and service nuweraa-api.
- Customer Web rendered at http://127.0.0.1:5173.
- Control Console rendered at http://127.0.0.1:5174.
- The previous shared-package named-export runtime error was no longer present in the supplied rendered-page screenshots after PR #33 was merged and the Vite servers restarted.

The contributor previously reported Node.js v24.22.0, npm 11.19.1, and Prisma 7.10.1. The CI workflow independently verifies clean locked dependency installation, Prisma validation, typecheck, build and tests on GitHub Actions.

## 4. Current shared-foundation status

**Completed and verified:**
- Root npm workspace and lockfile.
- NestJS modular-monolith API starter with liveness and fail-closed readiness endpoints.
- React + Vite + TypeScript Customer Web and Control Console starter screens.
- Shared compile-time TypeScript contracts for customer/platform role vocabularies, permission verbs, resolved actor-context shapes, API errors, pagination and audit-event envelope.
- Root build/typecheck/test scripts and a GitHub Actions workflow.
- Local development instructions and basic frontend/API runtime smoke checks.

**Still outstanding:**
- Authentication, invitations, password activation, TOTP MFA, recovery and session enforcement.
- API authentication/authorization guards and query-level Role + Scope + Permission enforcement.
- Server-derived tenant context, tenant lifecycle and suspended-tenant access gating.
- Domain modules for data sources, semantic mapping, quality, KPI calculations, alerts, reports, billing, support/recovery, AI and platform operations.
- Background worker/scheduler and real dependency-backed readiness checks.
- Initial PostgreSQL migration, reviewed candidate invariants, migration replay and two-tenant database/security tests.
- API integration, security and end-to-end suites beyond the three shared-contract smoke tests.

The shared actor-context interfaces are compile-time contracts only. They do not establish identity, grant permissions or enforce tenant boundaries. Those controls must be implemented on the backend.

## 5. Database status and safety

The local nuweraa database was inspected read-only by the contributor on 19 November 2026: PostgreSQL 18.7, zero application tables, no public._prisma_migrations, nuweraa_app login role present, inspected CONNECT and public-schema USAGE/CREATE permissions true, and a Prisma SELECT connection test successful.

No migration was generated or applied by PR #32 or PR #33. Preserve the existing nuweraa database. Use a separate disposable database such as nuweraa_migration_test only after the schema and tenant-ownership enforcement review is completed. Do not run migrate reset, db push or the candidate invariant SQL against the existing database.

## 6. Next implementation priority

The Team Lead / Member 01 now moves from shared scaffold ownership to the Member 01 foundation:
1. Complete tenant ownership-chain and SupportTicket/AuditEvent consistency review with affected domain owners.
2. Define and implement the server-side identity/actor/tenant context.
3. Implement customer/platform identity separation, invitation activation, TOTP MFA and recovery controls.
4. Implement default-deny Role + Scope + Permission authorization at API/query level.
5. Implement organization structure and tenant lifecycle/access gates.
6. Generate/review/replay the first migration only on the separate disposable database and add positive same-tenant plus negative cross-tenant tests.

Members 02–04 may continue independent domain logic, fixtures and test preparation against the shared contracts. Member 05 builds AI adapter and platform-operations features on this foundation; it must not create a competing workspace scaffold.

## 7. Verification boundaries

This record confirms the shared starter scaffold and its build/smoke baseline only. It does not certify full implementation, production readiness, security acceptance, migration readiness, regulatory compliance or supervisor approval.
