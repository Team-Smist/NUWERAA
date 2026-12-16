---
name: issue-resolution
description: >-
  Structured defect triage, root-cause diagnosis, non-destructive fix implementation, regression testing, and escalation procedure aligned with v1.7 ownership, PR disposition, and blocker templates. Use when diagnosing failing tests, builds, runtime errors, or integration defects.
---
# Issue Resolution & Blocker Triage (v1.7)

Follow this disciplined diagnosis-to-regression workflow without taking destructive shortcuts or bypassing Member ownership.

## Steps

1. **Reproduce & Capture Exact Evidence:** Run the failing check or inspect the error log (`npm run typecheck`, `npm run build`, `npm test`, or browser console/network trace) and record exact failure details, branch state, and live `main` vs static snapshot context (`00_START_HERE/SOURCE_PRECEDENCE_AND_TERMS.md`).
2. **Identify Domain Owner & v1.7 Disposition:** Map the defect to its accountable Member (`01`–`05`) and Phase A/B boundary (`05_MEMBER_WORK_PACKS/`, `06_SHARED_WORKFLOW/EXISTING_PR_AND_BRANCH_DISPOSITION_v1.7.md`, `CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md`). Check whether `packages/shared` Vite pre-bundling, Member 01 DB definitions, or Member 02 shared AuthN/AuthZ are involved.
3. **Isolate Root Cause:** Trace the actual code path (`read_file`, targeted logs). Never patch symptoms with silent fallbacks, widened permissions, fake readiness `200`, or hardcoded mock data.
4. **Coordinate Cross-Boundary Fixes:** Route any `prisma/schema.prisma`/migration/invariant SQL fix to Member 01 (`agent-07`) via DB change request, any shared `User`/`PlatformOperator` AuthN/AuthZ fix to Member 02 (`agent-08`), and any `@nuweraa/shared` contract change through `agent-03` + `agent-00`.
5. **Write Failing Regression Test First (Where Applicable):** Add a unit, API, security, or Playwright test reproducing the defect.
6. **Apply Minimal Clean Fix:** Implement the fix strictly within authorized domain files.
7. **Re-Verify Full Affected Suite:** Re-run `npm run db:validate`, `npm run typecheck`, `npm run build`, `npm test`, and targeted integration/browser tests after the final edit.
8. **Escalate Unresolved Blockers:** If blocked by Phase A handover gates, pending PR reviews (`#37`, `#40`, `#45`, `#48`, `#69`, `#74`), or deferred decisions (`D-035`, `D-040`, `D-050`), mark status `Blocked` using `10_EXECUTION_PLAN_2027_01_02/STATUS_AND_RISK_REGISTER_TEMPLATE.md` (Owner, Impact, Next Action, Due Date).
