---
name: pr-review
description: >-
  Comprehensive pull-request review checklist for NUWERAA verifying v1.7 Member 01 sole DB ownership, Member 02 shared AuthN/AuthZ boundary, Member 01-05 interface/domain alignment, v1.2/v1.4 compliance, shared contracts, and observed test evidence. Use before approving or merging any PR.
---
# Pull Request Review Checklist (v1.7)

Review every PR against NUWERAA's v1.7 operating model, ownership, database, security, and evidence gates before recommending approval.

## Review Dimensions

1. **Scope, Branch, Disposition & Ownership Check:**
   - Branch originates from `main` (no direct commits to `main`), accountable Member (`01`–`05`) is named, and overlap with `06_SHARED_WORKFLOW/EXISTING_PR_AND_BRANCH_DISPOSITION_v1.7.md` (`#37`, `#39`, `#40`, `#42`, `#45`, `#47`, `#48`, `#69`, `#71`, `#74`) is reconciled.
   - Member 05 PRs consume Member 02's platform auth and do not duplicate Members 01–04 tables or create competing app/API/shared workspaces.
2. **v1.7 Database Sole-Ownership Gate (`agent-07`):**
   - Only **Member 01** PRs modify `prisma/schema.prisma`, `prisma/migrations/`, `manual-invariants.candidate.sql`, or shared DB fixtures. Reject unapproved DB-definition edits from Members 02–05.
   - No commands touching `nuweraa`; schema/migration PRs include Member 01 + affected owner review and disposable-DB replay + positive/negative tests.
3. **Architecture & Decision Compliance (`agent-02`):**
   - Preserves modular monolith (`apps/api`), `customer-web` (`5173`) + `control-console` (`5174`), `D-032–D-052`, `v1.6.1` AuditEvent rules, and `NUWERAA_Blueprint_Pack_v1.4.zip` / `08_ORIGINAL_SOURCE_ARCHIVES/` unchanged.
4. **Contract & Code Quality (`agent-03`):**
   - `@nuweraa/shared` changes align with `CROSS_MEMBER_DEPENDENCY_REGISTER_v1.7.md` (`D-01`–`D-11`); no `eval()`, hardcoded production data, fake readiness, or secrets in code/logs/env.
5. **Security & Audit Gate (`agent-08`, `agent-09`, `agent-13`):**
   - Separate `User` / `PlatformOperator` auth owned by Member 02; Role + Scope + Permission (default deny) and server-derived `tenantId`; mutations emit masked append-only `AuditEvent`.
6. **Evidence Verification (`agent-15`):**
   - Includes post-edit output for `npm run db:validate`, `npm run typecheck`, `npm run build`, `npm test`, and API/DB/browser checks matching scope (never treat static screens, closed issues, or green unrelated CI as completion).

## Output Format
Return **Approve with Evidence**, **Request Changes** (listing blocking file/line items and owner), or **Escalate to Human Owner** (if protected gates are touched).
