---
name: vertical-slice
description: >-
  Executes the mandatory 12-step NUWERAA vertical-slice feature workflow aligned with v1.7 Phase A/B handover gates, Member 01 sole DB ownership, Member 02 shared AuthN/AuthZ, and 15-demo acceptance. Use when implementing any new feature increment or demo slice.
---
# Vertical Slice Implementation Workflow (v1.7)

Use this procedure for every NUWERAA feature increment so UI, API, persistence, security, tests, and audit evidence are delivered together.

## Steps

1. **Inspect Existing Code, Handover & Live Repo State:** Read the relevant v1.7 Member Work Pack (`docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/05_MEMBER_WORK_PACKS/`), target `DEMO_XX` guide (`11_FIFTEEN_MVP_DEMOS/`), approved specs (`02_APPROVED_REQUIREMENTS/`), and check live `git status`, `main`, open PRs (`EXISTING_PR_AND_BRANCH_DISPOSITION_v1.7.md`), and `prisma/schema.prisma`.
2. **Confirm Ownership, Dependencies & Phase A Gates:** Verify the accountable Member (`01`–`05`), dependency row (`CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md` `D-01`–`D-11`), and confirm whether **Database Handover Gate** (`M01`) and **Authentication Handover Gate** (`M02`) are accepted (`docs/project-control/RELEASE_GATE_EVIDENCE.json`). Do not treat DB-dependent Phase B work as accepted while Phase A gates are open.
3. **Define or Confirm Shared Contracts:** Coordinate with `agent-03` and affected owners to confirm DTOs, actor context, pagination, and error shapes in `packages/shared` (verify demo-guide logical routes against live `main`). Run `npm run build:shared`.
4. **Implement Real UI:** Build `apps/customer-web` (`M01` Super Admin, `M02` Admin, `M03` Team Leader, `M04` Member) or `apps/control-console` (`M05`) views with `loading`, `empty`, `success`, `error`, `denied`, `NO_DATA`/`STALE`, `D-033` suspended masked, and `D-049` `AI_UNAVAILABLE` states. Never use hardcoded mocks as acceptance.
5. **Implement Real NestJS API:** Build controllers, services, and validated DTOs in `apps/api/src/` under the authoritative domain owner.
6. **Implement Canonical Persistence:** Use `PrismaService` against `prisma/schema.prisma`. **Only Member 01 (`agent-07`) edits DB definitions** (`schema.prisma`, migrations, invariant SQL, shared DB fixtures); Members 02–05 submit DB change requests. Replay only on disposable PostgreSQL (never `nuweraa`).
7. **Enforce Authorization & Tenant Isolation:** Apply Member 02's separate `User` / `PlatformOperator` guards, server-derived `ResolvedCustomerActorContext` / `ResolvedPlatformActorContext`, Role + Scope + Permission (default deny), `1:1` Tenant–Organization scoping, and `D-033` suspended masking.
8. **Add Positive & Negative Tests:** Add unit tests, disposable-DB integration tests, and negative auth/IDOR/BOLA/cross-tenant tests (`agent-08`, `agent-09`, `agent-15`).
9. **Run Verification Commands:** Execute `npm run db:validate`, `npm run typecheck`, `npm run build`, and `npm test` from the repository root and confirm zero errors.
10. **Verify in Running Browser:** Start API (`3000`) and frontend (`5173` / `5174`) and verify real flows in a browser (`browser` subagent or Playwright) with zero console/API failures.
11. **Review Audit & Operations:** Verify masked append-only `AuditEvent` emissions (`D-044`, `v1.6.1`) and truthful `/api/v1/health/ready` & structured logging (`agent-13`, `agent-17`).
12. **Publish Mandatory Completion Report:** Report Feature/Demo ID, accountable Member & agents, changed files, branch/PR, exact commands executed, pass/fail output, browser & security evidence, limitations, and blockers; promote status (`In Progress` → `Code Complete` → `Verified` → `Demo Ready`).
