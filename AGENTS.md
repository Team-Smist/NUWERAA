# NUWERAA — AI Software Engineering Organisation

**Project:** NUWERAA (AI-Enabled Unified Multi-Source KPI Dashboard Platform) · **Team:** SMIST, University of Moratuwa  
**Target MVP Delivery:** **02 January 2027**  
**Goal:** Deliver working, verified vertical slices across Customer Web, Platform Control Console, NestJS Modular Monolith API, Worker/Scheduler, and Canonical PostgreSQL/Prisma Database.

---

## 1. Authoritative Handover & Source Precedence

The complete **NUWERAA v1.7 Master Engineering Handover** (including the v1.7.1 15-demo supplement) lives at:
`docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/` (start at [README.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/README.md) and [00_START_HERE/NUWERAA_v1.7_EXECUTION_ADDENDUM.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/00_START_HERE/NUWERAA_v1.7_EXECUTION_ADDENDUM.md)).

### A. Design & Policy Authority (Strict Precedence — Do Not Override Higher Authority)
Per [SOURCE_PRECEDENCE_AND_TERMS.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/00_START_HERE/SOURCE_PRECEDENCE_AND_TERMS.md):
1. Newest explicit project-owner decision or formally recorded approval.
2. Approved project rules: [MASTER_PROJECT_RULES_v1.6.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/00_START_HERE/MASTER_PROJECT_RULES_v1.6.md) and these workspace instructions.
3. Approved v1.5 Canonical Master ERD ([NUWERAA_v1.5_Canonical_Master_ERD.drawio](docs/database/NUWERAA_v1.5_Canonical_Master_ERD.drawio)) and user-approved clarifications `ERD-CL-01–07`.
4. Approved Finalization Decision Log `D-032–D-052` ([DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md](docs/architecture/DECISION_LOG_v1.4_FINALIZATION_2026-11-18.md)), `v1.6.1` AuditEvent Addendum ([AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md](docs/database/AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md)), and the 15 closed Version 1.2 decision groups ([02_APPROVED_REQUIREMENTS/BLUEPRINT_TEXT/](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/02_APPROVED_REQUIREMENTS/BLUEPRINT_TEXT/NUWERAA_00_Decision_Log_v1.2.md)).
5. Approved v1.2 cross-role model, v1.3 blueprints, and v1.4 Control Layer requirements (preserved in `02_APPROVED_REQUIREMENTS/` and [docs/source-of-truth/README.md](docs/source-of-truth/README.md); keep `NUWERAA_Blueprint_Pack_v1.4.zip` unchanged).
6. v1.7 execution allocation & Member 01–05 Work Packs (`05_MEMBER_WORK_PACKS/`, `06_SHARED_WORKFLOW/`, `10_EXECUTION_PLAN_2027_01_02/`, `11_FIFTEEN_MVP_DEMOS/`). v1.7 governs **execution sequencing and interface ownership** only; it never reopens closed v1.2 decisions or alters canonical model/role powers.

### B. Live Repository Status vs Static Snapshots
- **Static Snapshots (Historical Context Only):** Handover files such as `00_START_HERE/CURRENT_PROJECT_STATE.md` (06 Dec 2026, `main` `128e764b44e3ccfa142475949cddd285bafd8fd8`), `04_CURRENT_IMPLEMENTATION/IMPLEMENTATION_STATUS_MATRIX_v1.7.md`, and `07_TEST_AND_RELEASE_EVIDENCE/RELEASE_GATES_CHECKLIST.md` are point-in-time snapshots. Similarly, repo `docs/project-control/CURRENT_PROJECT_STATE.md` (`2026-11-30`) may lag behind `main` or local branches.
- **Live Authority:** Verify current `git status`, active branch, latest `main`, open PRs/reviews, CI runs, [RELEASE_GATE_EVIDENCE.json](docs/project-control/RELEASE_GATE_EVIDENCE.json), and actual test output before claiming current implementation state. Never infer completion from open/closed issues, unmerged PRs, or static UI screens.

---

## 2. Monorepo & Baseline Constraints

- **Apps & Shared Contracts:**
  - `apps/api` — NestJS modular-monolith REST API (`/api/v1/health/live`, `/api/v1/health/ready`, `prisma`, `kpi` modules).
  - `apps/customer-web` — React + Vite + TypeScript Customer Application (port `5173`, hosting all 4 customer role experiences).
  - `apps/control-console` — React + Vite + TypeScript Platform Control Console (port `5174`, platform operator experience).
  - `packages/shared` (`@nuweraa/shared`) — shared TypeScript contracts (`ResolvedCustomerActorContext`, `ResolvedPlatformActorContext`, roles, permissions, `ApiErrorResponse`, `PageRequest`, `AuditEventEnvelope`).
- **Database & Architecture:**
  - One canonical `prisma/schema.prisma` (81 models, 29 enums, Prisma 7.10.1 via `prisma7.config.ts`), one ordered `prisma/migrations/` stream, one PostgreSQL DB, and shared-domain worker/scheduler. No microservices, Kafka, Redis, or separate data warehouse.
  - Preserve existing local `nuweraa` database intact; use a separate disposable database (`nuweraa_migration_test`) for migration replay and DB tests. Never execute `prisma/manual-invariants.candidate.sql` wholesale.
  - Keep `DEACTIVATED` terminal (`D-042`), permanent tenant deletion execution disabled pending `D-035`, and commercial plan values configurable pending `D-040`.

---

## 3. v1.7 Phased Execution & Member 01–05 Ownership

Per [ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES_v1.7.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/06_SHARED_WORKFLOW/ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES_v1.7.md) and `05_MEMBER_WORK_PACKS/`:

### Phase A — Mandatory Foundations & Handover Gates (Target Checkpoint: 07–13 Dec 2026)
- **Phase A1 — Database Sole Ownership (Member 01):** Member 01 is the **sole implementation owner** for all database-definition/change artifacts (`prisma/schema.prisma`, models/enums/relations/indexes/constraints, invariant SQL, `prisma/migrations/`, shared DB fixtures, DB test infrastructure). Members 02–05 submit DB change requests; they do not independently edit DB definitions.
- **Phase A2 — Shared AuthN/AuthZ Ownership (Member 02):** Member 02 owns shared Authentication & Authorization implementation across both separate identity domains (`User` and `PlatformOperator`): credentials, invitations/activation, MFA, sessions, recovery integration, server-derived actor/tenant/scope context, Role + Scope + Permission default-deny guards, and auth tests/audit integration. *(Known conflict to reconcile by 08 Dec 2026: Issue `#45` still names M01↔M05; update contract so M02 owns shared AuthN/AuthZ and M05 consumes it.)*
- **Gate Rule:** Both the **Database Handover Gate** (Member 01) and **Authentication Handover Gate** (Member 02) must be accepted before Phase B database-dependent role interfaces enter full delivery.

### Phase B — Five Integrated Interface Workstreams (After Both Gates; 27-Day Roadmap to 02 Jan 2027)

| Member | Phase B Interface (`customer-web` / `control-console`) | Retained Authoritative Domain Accountability | Primary Specialist Agents |
|---|---|---|---|
| **Member 01 (Team Lead)** | **Customer Super Admin** (`customer-web`) | Sole DB definition owner; Tenant/Organization/OU/Team domain & lifecycle; deletion approval | `agent-07`, `agent-03`, `agent-05`, `agent-06` |
| **Member 02** | **Customer Admin** (`customer-web`) | Shared customer + platform AuthN/AuthZ; data sources, connectors, semantic mapping, quality profiling & source support | `agent-08`, `agent-10`, `agent-05`, `agent-06` |
| **Member 03** | **Customer Team Leader** (`customer-web`) | Deterministic KPI engine (`NUMERIC(20,6)`), targets, statuses, breaches, dashboards; plans, 7-day trial, PayHere billing & eligibility facts | `agent-11`, `agent-12`, `agent-05`, `agent-06` |
| **Member 04** | **Customer Member** (`customer-web`) | Alert lifecycle (`OPEN → ACKNOWLEDGED → RESOLVED`), escalation, root cause/follow-up, notifications, PDF/CSV reports, `AuditEvent` conventions & audit views | `agent-13`, `agent-05`, `agent-06` |
| **Member 05** | **Control Console** (`control-console`) | Shared configurable OpenAI adapter, advisory AI safety & fallback, anomaly cues (`rolling median + MAD`), worker/scheduler, health/readiness & platform operations | `agent-14`, `agent-05`, `agent-17` |

Interface ownership covers screens, navigation, client integration, interface orchestration, states, accessibility, tests, and browser evidence; it **never** transfers underlying domain authority or merges `Customer Super Admin` with `Platform Super Admin`.

---

## 4. Agent Organisation & Handover Index

- **Coordinator:** `agent-00-chief-orchestrator` uses the 27-day roadmap ([33_DAY_DELIVERY_ROADMAP.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/10_EXECUTION_PLAN_2027_01_02/33_DAY_DELIVERY_ROADMAP.md)), [CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/06_SHARED_WORKFLOW/CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md), [EXISTING_PR_AND_BRANCH_DISPOSITION_v1.7.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/06_SHARED_WORKFLOW/EXISTING_PR_AND_BRANCH_DISPOSITION_v1.7.md), and release-gate evidence.
- **Product & 15 Demos:** `agent-01-product-manager` and `agent-15-qa-test-automation` bind directly to [README_15_DEMO_BUILD_GUIDES.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/11_FIFTEEN_MVP_DEMOS/README_15_DEMO_BUILD_GUIDES.md), [15_DEMO_OWNERSHIP_AND_DELIVERY_MATRIX.md](docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/11_FIFTEEN_MVP_DEMOS/15_DEMO_OWNERSHIP_AND_DELIVERY_MATRIX.md), and `DEMO_01`–`DEMO_15`.
- **Specialists (`agent-01`–`agent-18`), Rules (`.agents/rules/`), Skills (`.agents/skills/`):** Always consult the relevant v1.7 folder (`02_APPROVED_REQUIREMENTS/`, `03_CANONICAL_DESIGN/`, `05_MEMBER_WORK_PACKS/`, `06_SHARED_WORKFLOW/`, `10_EXECUTION_PLAN_2027_01_02/`, `11_FIFTEEN_MVP_DEMOS/`) before implementing.

---

## 5. Policy-Governed Autonomous Execution (`D-053`–`D-058`) & Non-Delegable Sponsor Gates

Per Sponsor-approved **[DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md](docs/architecture/DECISION_LOG_v1.8_AUTONOMOUS_GOVERNANCE_2026-12-08.md)** (`2026-12-08`):
- **Pre-Approved Under Machine-Enforced Policy (`Zero-Touch`):**
  - **`D-053` (Schema Refinement Envelope):** Member 01 (`agent-07`) sole implementation of ERD-preserving physical constraints (`@unique`, `@@unique`, `@@index`, `DB-CR-01..03`, and table-specific `001..003` PostgreSQL `CHECK`/ownership/append-only triggers) attested by `agent-02` + `agent-09`.
  - **`D-054` (Forward-Only Disposable Migrations):** Member 01 (`agent-07`) generating ordered forward-only migrations in `prisma/migrations/` and replaying strictly via `node scripts/run-disposable-db-tests.mjs` on disposable `nuweraa_migration_test` (verified by `scripts/verify-migration-policy.mjs` and `.agents/hooks.json`).
  - **`D-055` (Monotonic Security Hardening):** Member 02 (`agent-08`) and domain specialists implementing/tightening separate `User`/`PlatformOperator` auth, MFA, sessions, global default-deny `APP_GUARD`, R+S+P, `D-033` masking, `D-038` webhooks, `D-049` advisory AI safety, and `v1.6.1` `AuditEvent` controls (verified by `scripts/verify-security-policy.mjs`, 5 adversarial negative suites, and `agent-09` mandatory sign-off).
  - **`D-056` (Tree-Hash Attested PR Auto-Merge & Two-Step Gate Promotion):** Policy-compliant PR auto-merge (`gh pr merge --auto --squash`, never `--admin`) and two-step post-merge `RELEASE_GATE_EVIDENCE.json` updates for Phases 2–4 once multi-agent attestations (`docs/project-control/attestations/PR-<n>.json`) and all CI jobs pass.
  - **`D-057` & `D-058`:** Disposable local/CI rehearsals with synthetic `D-051` data and standing multi-agent parallelism for Member 02 prioritizing golden CSV + `D-051` Retail & Supermarket first after closing the Auth Gate.
- **Non-Delegable Human-Owner Gates (`Fail-Safe Suspend` — Never Bypass):** Reopening v1.2/`D-032–D-052` decisions; adding/dropping/renaming canonical v1.5 ERD models/enums or relaxing ownership FKs; destructive DDL or **any** operation targeting preserved `nuweraa`; weakening MFA, `APP_GUARD`, `@Public()` allowlist, or role ceilings; post-bootstrap edits to **Ring-0** control-plane files (`.agents/**`, `AGENTS.md`, `.github/workflows/**`, `scripts/verify-*.mjs`, `scripts/run-disposable-db-tests.mjs`, `scripts/generate-project-status.mjs`, root `package.json` scripts, `docs/source-of-truth/**`, `docs/handovers/**`); enabling `D-035` permanent deletion; inventing `D-040` commercial pricing/taxes; live PayHere charging (`D-038`); production deployment/secrets (`D-050`); and **Phase 5 Final MVP Release Sign-Off (`02 January 2027`)**.

Every feature increment follows the 12-step `vertical-slice` skill (`Not Started` → `In Progress` → `Code Complete` → `Verified` → `Demo Ready` | `Blocked` | `Suspended`) and records verified evidence in `docs/project-control/EXECUTION_STATE.json` and sharded `decisions/` / `attestations/` ledgers. Never claim unverified work is done.
