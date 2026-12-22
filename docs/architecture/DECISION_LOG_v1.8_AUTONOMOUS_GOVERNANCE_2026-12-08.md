# NUWERAA v1.8 — Policy-Governed Zero-Touch Autonomous Engineering Decision Log

**Decision Date:** `08 December 2026` (`2026-12-08T08:13:36+05:30`)  
**Document ID:** `NWR-GOV-AUTONOMY-v1.8`  
**Proposer:** Chief Engineering Orchestrator (`agent-00-chief-orchestrator`)  
**Independent Reviewers:** `agent-02-solution-architect`, `agent-07-database-prisma-architect`, `agent-09-application-security`, `agent-16-devops-cicd`  
**Approver:** Project Owner / Sponsor *(Formally Approved — Historical `2026-12-08` Record)*  

> **Governance Clarification (`2026-12-16`):** Per [Official Role Mapping](../governance/ROLE_MAPPING_MEMBER_01_TEAM_LEADER_PROJECT_OWNER.md), **NUWERAA has no separate Project Sponsor role**; **Member 01**, **Team Leader**, and **Project Owner** are held by one individual. Historical `2026-12-08` `"Project Sponsor"` wording below is preserved intact as historical evidence and superseded for active governance by **Project Owner approval** (while Ring-0, GitHub repository administration, and independent reviewer/security authorities remain separate).
**Precedence:** Recorded under `SOURCE_PRECEDENCE_AND_TERMS.md` §A.1 and `CHANGE_CONTROL_AND_APPROVAL_PROVENANCE.md`. Supersedes repetitive individual human prompts in `AGENTS.md` §5 and `.agents/rules/*` **only** within the machine-enforced policy envelopes below; preserves all closed v1.2 decision groups, v1.5 Master ERD (81 models, 29 enums), `D-032–D-052`, `v1.6.1` `AuditEvent` rules, and v1.7 Member 01–05 accountability unchanged.

---

## Approved Policy Decisions (`D-053` – `D-058`)

### `D-053` — Policy-Governed Canonical Schema Refinement Envelope
- **Date / Proposer / Approver:** `2026-12-08` · `agent-00` · Project Sponsor (Approved)
- **Rationale:** Replace per-constraint/per-index manual prompts within the approved 81-model v1.5 ERD with deterministic AST/DDL policy verification under Member 01 sole ownership.
- **Chosen Option:** Pre-authorize **Member 01 (`agent-07`) exclusively** (owning `prisma/schema.prisma`, `prisma7.config.ts`, `prisma/invariants/**`, `prisma/manual-invariants.candidate.sql`) to implement ERD-preserving, non-destructive physical schema refinements (`@unique`, `@@unique`, `@@index`, table-specific PostgreSQL `CHECK` constraints and triggers implementing `NWR-DB-MIG-001`, `NWR-OWN-DEC-002`, and `v1.6.1`, plus `DB-CR-01..03` including `CustomerInvitation.invitedByUserId` nullable XOR `invitedByPlatformOperatorId` for `DEMO_04` initial Super Admin onboarding). Never adds/removes/renames canonical models/enums, never weakens `onDelete: Restrict` to `Cascade`/`SetNull`, never relaxes tenant/organization ownership FKs to nullable, and locks Phase B DB-CRs behind Phase A1 closure of the 61 ownership edges, `SupportTicket` tenant bridge, and `v1.6.1` `AuditEvent` invariants. Requires `agent-02` + `agent-09` attestations.
- **Rejected Options:** Allowing M02–M05 schema edits; open-ended FK nullability relaxation; manual prompts per index/constraint.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Amends `AGENTS.md` §5, `.agents/rules/{engineering-autonomy,database-security}.md`; preserves v1.5 Master ERD & `CL-OPEN-12` UML baseline; governs `prisma/**`, `PrismaService`, and `tests/database/**`.
- **Migration Impact:** Feeds forward-only DDL into `prisma/migrations/` under `D-054`.
- **Verification Plan:** `node scripts/verify-migration-policy.mjs`, `npm run db:validate`, `npm run db:generate`, `agent-02` + `agent-09` tree-hash attestations.

### `D-054` — Policy-Governed Forward-Only Migration Stream & Disposable PostgreSQL Replay
- **Date / Proposer / Approver:** `2026-12-08` · `agent-00` · Project Sponsor (Approved)
- **Rationale:** Forward-only Prisma migrations replayed strictly on disposable `nuweraa_migration_test` are non-destructive when ambient `.env` leaks, destructive DDL, and `nuweraa` connections are mechanically blocked.
- **Chosen Option:** Pre-authorize **Member 01 (`agent-07`)** (single M01 migration lease) to generate monotonically ordered forward-only migrations in `prisma/migrations/` and replay them strictly via `node scripts/run-disposable-db-tests.mjs` against URL-decoded `/^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i` on `127.0.0.1`/`localhost` (verified at runtime via `SELECT current_database()`). `.agents/hooks.json` blocks `db:migrate:dev`, `prisma migrate dev/reset/resolve`, `prisma db push/execute`, and `nuweraa` targets; `scripts/verify-migration-policy.mjs` enforces SHA-256 immutability of merged migrations + `migration_lock.toml` and blocks `DROP`, `TRUNCATE`, `DISABLE TRIGGER`, `CASCADE`, `SET NULL`, `ROW LEVEL SECURITY`, `DO $$`, `COPY ... FROM PROGRAM`, `$queryRawUnsafe`, and `$executeRawUnsafe`.
- **Rejected Options:** Running `prisma migrate dev` against ambient `.env`; modifying merged `migration.sql` files; touching preserved `nuweraa`.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Amends `AGENTS.md` §5, `.agents/rules/database-security.md`, `AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md` §7; governs `prisma/migrations/**`, `scripts/run-disposable-db-tests.mjs`, `scripts/verify-migration-policy.mjs`, and `.github/workflows/ci.yml`.
- **Migration Impact:** Produces single canonical ordered `prisma/migrations/` history replayed on `nuweraa_migration_test`; preserved `nuweraa` untouched.
- **Verification Plan:** `prisma migrate deploy` on empty `nuweraa_migration_test` + catalog, 2-tenant positive/negative, and 4-client `FOR UPDATE` concurrency suites.

### `D-055` — Monotonic Security Implementation vs. Sponsor-Gated Security Policy Mutation
- **Date / Proposer / Approver:** `2026-12-08` · `agent-00` · Project Sponsor (Approved)
- **Rationale:** Separate autonomous implementation/hardening of approved security controls from Sponsor-gated policy relaxation.
- **Chosen Option:** Pre-authorize **Member 02 (`agent-08`)** (reconciling Issue `#45` so M02 owns shared `User` + `PlatformOperator` AuthN/AuthZ and M05 consumes it) and domain specialists to implement and tighten authentication, 24h hashed invitations, Argon2/scrypt passwords, AES-256-GCM TOTP MFA + hashed recovery codes, `D-037` 30-min recovery, opaque DB sessions, global default-deny `APP_GUARD`, server-derived `ResolvedCustomerActorContext` / `ResolvedPlatformActorContext` (`D-032`, `D-043`), `D-033` suspended masking, `D-034` platform boundaries, PayHere webhook verification (`D-038`/`D-039`), advisory AI guards (`D-049`), and append-only `v1.6.1` `AuditEvent` emission. Enforced by `scripts/verify-security-policy.mjs` (pinned `@Public()` allowlist, global `APP_GUARD` presence, append-only `auditEvent` delegate, monotonic security-test assertion floor) and `agent-09` mandatory veto.
- **Rejected Options:** Decorator-only checks without `APP_GUARD`; dev auth-bypass flags; optional MFA.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Amends `AGENTS.md` §5, `.agents/rules/{engineering-autonomy,identity-tenancy-security}.md`; governs `apps/api/src/**`, `packages/shared/src/auth/**`, `scripts/verify-security-policy.mjs`, `tests/security/**`.
- **Migration Impact:** None beyond `D-053`.
- **Verification Plan:** `node scripts/verify-security-policy.mjs` + 5 adversarial negative security test suites + `agent-09` attestation.

### `D-056` — Ring-0 Protected, Tree-Hash Attested PR Auto-Merge & Two-Step Gate Promotion
- **Date / Proposer / Approver:** `2026-12-08` · `agent-00` · Project Sponsor (Approved)
- **Rationale:** Eliminate routine Sponsor PR review/merge clicks while preventing self-attestation forgery, `headSha` commit loops, `GITHUB_TOKEN` workflow suppression, and `generate-project-status.mjs` validation errors.
- **Chosen Option:**
  1. **Ring-0 Freeze:** Post-bootstrap, `.github/workflows/**`, `.agents/**`, `AGENTS.md`, `scripts/verify-*.mjs`, `scripts/run-disposable-db-tests.mjs`, `scripts/generate-project-status.mjs`, root `package.json` scripts, `docs/source-of-truth/**`, `NUWERAA_Blueprint_Pack_v1.4.zip`, and `docs/handovers/**` are Ring-0 frozen (CI runs verifiers from trusted `origin/main`).
  2. **Tree-Hash Multi-Agent Attestation:** `agent-00` records `docs/project-control/attestations/PR-<n>.json` from read-only reviews of `agent-03` + `agent-09` + `agent-15` (+ `agent-07` for DB, + `agent-02` for cross-module architecture; author $\neq$ reviewers), bound to `attestedSourceTreeSha` (SHA-256 of tracked git tree excluding `docs/project-control/attestations/**`).
  3. **Read-Only CI Gate + User-Session Auto-Merge:** `.github/workflows/policy-gate.yml` validates attestations as a status check; `agent-00` arms `gh pr merge --auto --squash --delete-branch` (`--admin`/`--bypass` hook-blocked).
  4. **Two-Step Gate Promotion:** Phases 2–4 & Phase A1/A2 Handover Gates in `RELEASE_GATE_EVIDENCE.json` (`schema_version: 1`, `evidence[].type` $\in$ `{"pull_request", "workflow_run", "issue"}`) are promoted in a post-merge PR citing already-merged PR numbers and completed `CI` `workflow_run` IDs. **Phase 5 Final MVP Release (`02 Jan 2027`) remains Sponsor-only.**
- **Rejected Options:** `headSha` inside `PR-<n>.json`; `GITHUB_TOKEN` Actions auto-merge; pre-merge single-step `RELEASE_GATE_EVIDENCE.json` promotion.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Amends `AGENTS.md` §5, `.agents/rules/{engineering-autonomy,git-and-branch-safety}.md`, `NUWERAA_v1.7_EXECUTION_ADDENDUM.md` §3, `STATUS_UPDATE_RULES.md`.
- **Migration Impact:** None.
- **Verification Plan:** `node scripts/verify-pr-policy.mjs`, `node scripts/verify-handover-gate.mjs`, `tests/project-status-generator*.test.mjs`, and `policy-gate.yml`.

### `D-057` — Environment Tiering: Autonomous Rehearsal vs. Production & Commercial Hard Freeze
- **Date / Proposer / Approver:** `2026-12-08` · `agent-00` · Project Sponsor (Approved)
- **Rationale:** Enable zero-touch local/CI rehearsals with synthetic `D-051` data while keeping production infra, real money, and deferred legal/commercial terms strictly Sponsor-gated.
- **Chosen Option:** Pre-authorize local, disposable-DB (`nuweraa_migration_test`), and CI rehearsals using synthetic `D-051` datasets, env-managed OpenAI/PayHere sandbox adapters with deterministic offline fallbacks, local Mailpit/private-dir storage, and disposable backup/restore drills. Retain Sponsor-only gate on production hosting/secrets (`D-050`), live PayHere charging (`D-038`/`D-041`), commercial pricing/taxes (`D-040`), and `D-035` permanent deletion execution.
- **Rejected Options:** Live PayHere auto-charging; invented SaaS pricing; enabling `D-035` deletion; autonomous production deployment.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Preserves `D-035`, `D-036`, `D-038–D-041`, `D-049–D-051`, `CL-OPEN-12` unchanged; clarifies `AGENTS.md` §5.
- **Migration Impact:** None.
- **Verification Plan:** `node scripts/verify-security-policy.mjs` (`D-035` deletion block, `NODE_ENV === "test"` mock confinement, zero committed secrets).

### `D-058` — Standing Member 02 Multi-Agent Parallelism & Wave-1 Golden-Path Sequencing
- **Date / Proposer / Approver:** `2026-12-08` · `agent-00` · Project Sponsor (Approved)
- **Rationale:** Protect critical-path schedule across Member 02's 6 demos (`DEMO_02, 03, 05, 06, 07, 08`) without dropping any Member 02 domain accountability.
- **Chosen Option:** Run `agent-08`, `agent-10`, `agent-06`, and `agent-05` in parallel worktrees under Member 02 accountability: (1) Phase A2 Auth Gate (`DEMO_02, 03` + `#45`) first (`08–13 Dec`); (2) golden **CSV + `D-051` Retail & Supermarket** (`DEMO_05, 06, 07, 08`) to `Demo Ready` second (`14–21 Dec`); (3) secondary Wave-1 connectors (`Excel`, `PostgreSQL`, `REST API`) third as capacity permits before `28 Dec` freeze.
- **Rejected Options:** Dropping Auth or Data Sources; horizontal 7-connector build before 1 working E2E source-to-KPI path.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Operationalizes `15_DEMO_OWNERSHIP_AND_DELIVERY_MATRIX.md` & `33_DAY_DELIVERY_ROADMAP.md` (`D-045`, `D-046`, `D-051`).
- **Migration Impact:** None.
- **Verification Plan:** Per-demo acceptance tracking in `docs/project-control/EXECUTION_STATE.json` + explicit limitations disclosure on `02 Jan 2027`.

### `D-059` — Designation of Member 01 (Team Leader / Project Owner) as Authorized Human-Owner Authority for Ring-0 Technical Governance Authorization
- **Date / Proposer / Approver:** `2026-12-17` · Project Owner (`Member 01 = Team Leader = Project Owner`) · Project Owner *(Explicitly Approved Governance Decision)*
- **Rationale:** Clarify who holds the Human-Owner Ring-0 technical governance approval authority under `D-056` in the absence of a separate Project Sponsor role, without weakening independent review, security, CI, or GitHub repository controls.
- **Chosen Option:** Narrowly designate **Member 01 (Team Leader / Project Owner)** as the authorized **Human-Owner authority** for Ring-0 technical governance authorization in NUWERAA, empowered solely to grant or reject the required Human-Owner Ring-0 technical governance approval (including `[RING0-BOOTSTRAP]` authorization) for specific, reviewed Ring-0 changes.
  - **Strict Non-Bypass Safeguards:** This designation does **not** bypass `D-056`, independent multi-agent reviews, security reviews, exact-tree attestations (`docs/project-control/attestations/PR-<n>.json`), CI gates, or applicable branch protections, and does **not** infer or grant GitHub repository administrator permissions.
  - **No Automatic PR Authorization:** Recording `D-059` establishes the authority only; each Ring-0 PR (such as PR #84) still requires explicit per-PR Human-Owner `[RING0-BOOTSTRAP]` authorization bound to its exact commit SHA and source tree SHA after prerequisites are satisfied.
- **Rejected Options:** Leaving Ring-0 Human-Owner authority unassigned; treating Project Owner status as an automatic bypass of `D-056` reviews/CI or as GitHub administrator privilege; modifying Ring-0 files (`AGENTS.md`, `scripts/verify-*.mjs`) as part of documenting this designation.
- **Affected Requirements / ERD / UML / API / Prisma / Tests:** Preserves all Version 1.2 decisions, `D-032`–`D-058`, canonical v1.5 ERD, and Member 01–05 ownership boundaries intact; updates `ROLE_MAPPING_MEMBER_01_TEAM_LEADER_PROJECT_OWNER.md` and `docs/architecture/README.md`.
- **Migration Impact:** None.
- **Verification Plan:** `node scripts/verify-pr-policy.mjs`, `node scripts/verify-security-policy.mjs`, `node scripts/verify-handover-gate.mjs`, and independent `D-056` multi-agent review.
