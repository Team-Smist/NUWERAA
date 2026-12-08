---
trigger: always_on
---
# Testing & Verification Rules

## Definition of Done (Aligned with v1.7 Execution Charter & 15-Demo Guides)
- A feature or demo is **NOT** complete because a UI screen exists, TypeScript compiles, a PR opens/merges, a GitHub issue closes, or a smoke CI job passes.
- Status progression requires observed evidence (`10_EXECUTION_PLAN_2027_01_02/EXECUTION_CHARTER.md`):
  - `In Progress`: assigned owner, branch, contract check; mocks allowed only for isolated UI work and must be labelled non-acceptance.
  - `Code Complete`: UI + real API + persistence + server auth implemented; typecheck & build pass.
  - `Verified`: unit + disposable-DB integration + positive/negative API auth/tenant-isolation tests + live browser verification pass.
  - `Demo Ready`: full 12-step vertical slice and repeatable end-to-end demo journey verified against `11_FIFTEEN_MVP_DEMOS/`, audit events, and operational logs.

## Required Verification Commands
- Baseline workspace checks (run from repo root):
  - `npm run db:validate`
  - `npm run db:generate` (when schema changed by Member 01)
  - `npm run typecheck`
  - `npm run build`
  - `npm test`
- Backend unit/integration suite: `npm run test --workspace @nuweraa/api`
- Database integration & two-tenant negative tests: run only against a disposable database (e.g., `nuweraa_migration_test`), never `nuweraa`.
- Browser verification: verify real `customer-web` (`5173`) / `control-console` (`5174`) against real `api` (`3000`) via Playwright or live browser inspection with zero uncaught console/network errors.

## Honest Evidence & Status Reporting
- Distinguish approved requirements, planned work, branch code, merged `main` code, verified behavior, and static package snapshots (`06 Dec 2026`, `128e764`) vs live GitHub state.
- Report only commands actually executed and results observed after the final edit; state exact scope, counts, skipped cases, or mocked boundaries explicitly.
