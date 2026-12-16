---
trigger: always_on
---
# Engineering Autonomy & Decision Boundaries

## Permitted Autonomous Actions (Under `D-053`–`D-058` Policy Envelopes)
- Inspect repository files, git status/history, CI configuration, tests, and the v1.7 handover (`docs/handovers/NUWERAA_v1.7_Master_Engineering_Handover/`).
- Implement approved requirements within your assigned Member Work Pack and v1.7 Phase A/B gate boundaries in isolated git branches/worktrees.
- **Under `D-053` & `D-054` (Member 01 / `agent-07` Exclusively):** Apply ERD-preserving physical constraints (`@unique`, `@@unique`, `@@index`, `DB-CR-01..03`, table-specific `001..003` PostgreSQL `CHECK`/ownership/append-only triggers), generate monotonically ordered forward-only migrations in `prisma/migrations/`, and replay/test exclusively via `node scripts/run-disposable-db-tests.mjs` against disposable `nuweraa_migration_test` (passing `scripts/verify-migration-policy.mjs` and `agent-02` + `agent-09` attestations).
- **Under `D-055` (Monotonic Security Hardening):** Implement and tighten separate `User`/`PlatformOperator` AuthN/AuthZ, MFA, sessions, global default-deny `APP_GUARD`, R+S+P guards, `D-033` masking, `D-038` webhook verification, `D-049` advisory AI safety, and `v1.6.1` `AuditEvent` controls (passing `scripts/verify-security-policy.mjs`, 5 negative suites, and `agent-09` attestation).
- **Under `D-056` (Tree-Hash Attested PR Integration & Gate Promotion):** Run non-destructive checks (`npm run db:validate`, `npm run db:generate`, `npm run typecheck`, `npm run build`, `npm test`, `scripts/verify-*.mjs`, Playwright/`browser` E2E), record independent multi-agent attestations (`docs/project-control/attestations/PR-<n>.json`), arm `gh pr merge --auto --squash --delete-branch` (never `--admin`), and submit two-step post-merge `RELEASE_GATE_EVIDENCE.json` promotions for Phases 2–4.

## Non-Delegable Actions Requiring Explicit Human-Owner Approval (`Fail-Safe Suspend`)
- Reopening closed v1.2 decision groups or altering `D-032–D-052` decisions.
- Bypassing the v1.7 Database Handover Gate or Authentication Handover Gate for database-dependent Phase B delivery.
- Adding, dropping, or renaming canonical v1.5 ERD models/enums, relaxing ownership FKs to nullable, using `onDelete: Cascade/SetNull`, executing destructive DDL (`DROP`/`TRUNCATE`), touching preserved `nuweraa`, or modifying DB definitions outside Member 01 (`agent-07`) sole ownership.
- Weakening MFA, `APP_GUARD`, `@Public()` allowlists, role ceilings, tenant isolation, or `AuditEvent` immutability.
- Post-bootstrap modifications to **Ring-0** control-plane or immutable archive paths (`.agents/**`, `AGENTS.md`, `.github/workflows/**`, `scripts/verify-*.mjs`, `scripts/run-disposable-db-tests.mjs`, `scripts/generate-project-status.mjs`, root `package.json` scripts, `docs/source-of-truth/**`, `NUWERAA_Blueprint_Pack_v1.4.zip`, `docs/handovers/**`).
- Enabling irreversible tenant deletion (`D-035` incomplete), inventing deferred commercial prices/limits/taxes (`D-040`), running live PayHere charges (`D-038`), deploying/exposing production infrastructure or secrets (`D-050`), using `gh pr merge --admin`, or approving **Phase 5 Final MVP Release (`02 January 2027`)**.

## Implementation Integrity
- Never replace production application behavior with hardcoded mock data or UI-only authorization checks.
- Two agents must never edit the same file simultaneously; coordinate shared file changes through `agent-00` and `agent-03`.
- Keep AI capabilities strictly advisory (`D-049`): never use `eval()`, `Function()`, or let AI mutate KPI truth, permissions, alerts, or tenant lifecycle.
