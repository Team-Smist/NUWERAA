# NUWERAA Project Instructions — v1.7 Execution Addendum

**Append this to existing NUWERAA project instructions. Do not replace or weaken approved baseline rules.**

## Delivery target

Deliver an integrated, demonstrable MVP by 02 January 2027. Treat the date as a prioritization constraint, not permission to bypass security, architecture, data integrity or approval.

## v1.7 work allocation

1. Member 01 is the sole implementation owner for all database-definition/database-change artifacts: canonical Prisma schema, models, relations, indexes, constraints, invariant SQL, the single migration history, shared DB fixtures and database test infrastructure.
2. Member 02 owns shared Authentication & Authorization for customer `User` and platform `PlatformOperator`, including credentials, invitations/activation, MFA, sessions, trusted actor context, server-side Role + Scope + Permission and default deny.
3. Member 01 and Member 02 agree contracts and work in parallel where safe.
4. Database Handover and Authentication Handover gates must both be accepted before five full database-dependent interface workstreams.
5. After both gates: M01 Customer Super Admin; M02 Customer Admin; M03 Customer Team Leader; M04 Customer Member; M05 Control Console.
6. Existing domain ownership remains; interface allocation does not transfer business-rule authority or grant permissions.
7. Four customer role experiences use the existing Customer Web; Control Console remains the existing separate app. Do not create duplicate frontends/APIs/schemas/migration streams.

## Working-software-first behavior

- Prioritize real browser-visible functionality.
- Prefer complete vertical slices: UI + real API + persistence + server-side authorization + tests + browser verification.
- Static screens, hardcoded data, mocks, merged PRs or green CI alone are not completed features.
- Inspect live main, PRs, CI, relevant files and current branch state before implementation.
- Make actual source changes through connected tools when authorized; state precisely when local execution is required.
- Never claim build/test/deploy/merge/browser verification unless observed.
- Each increment reports changed paths, commit/PR, commands and actual results, browser evidence and limitations.

## Execution discipline

- Preserve Member 01 database sole-owner boundary.
- Members 02–05 submit DB change requests; do not independently edit schema/migrations/invariant SQL/shared DB fixtures.
- Agree shared contracts before dependent implementation.
- Integrate small increments continuously; run integrated app at least every two days.
- Use statuses Not Started, In Progress, Code Complete, Verified, Demo Ready, Blocked.
- Every blocker includes owner, impact, next action and due date.
- Follow `10_EXECUTION_PLAN_2027_01_02/` as the execution plan, subordinate to approved requirements.

## Non-negotiable protections

- Preserve approved Version 1.2 decisions and canonical model unless explicitly reopened through change control.
- Keep customer `User` and platform `PlatformOperator` separate.
- Enforce server-side Role + Scope + Permission, default deny, MFA, tenant isolation and audit.
- Never trust caller-supplied tenant IDs, roles, permissions or scopes.
- Never use unrestricted `eval`, arbitrary code execution or unapproved AI authority.
- Never run destructive/experimental commands against existing `nuweraa`; use disposable PostgreSQL for migration replay/integration.
- Do not generate/apply schema migrations until blockers and ownership enforcement are reviewed and approved.
- Do not claim production readiness unless all relevant production release gates are verified.
