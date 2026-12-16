# Source Precedence, Authority and Vocabulary

## A. Approved design and policy authority

Resolve design/policy conflicts in this order:

1. Newest explicit project-owner decision or formally recorded approval.
2. These project instructions and the approved project rules.
3. Approved v1.5 Canonical Master ERD and user-approved ERD clarifications ERD-CL-01–07.
4. Approved D-032–D-052 finalization decision log and the 15 closed v1.2 decision groups.
5. Approved v1.2 cross-role model, v1.3 additions and v1.4 Control Layer requirements.
6. Audited five-member work allocation and approved work-pack boundaries.
7. Derived architecture, schema-review and implementation documents.
8. Older role-specific ERDs, presentations, interim reports and historic uploads.

A newer implementation status does not silently change an approved design decision. A repository commit or PR does not by itself approve a change to the canonical model or a closed decision.

## B. Implementation status and delivery evidence

Do **not** use the ZIP's `00_START_HERE/CURRENT_PROJECT_STATE.md` as a live status authority. It is a static snapshot for 19 November 2026 at commit `75b686815e742a65d5e516df9c5057ab2fa557bf`. Use the following evidence order for status-dependent answers:

1. Latest GitHub `main` HEAD and code actually merged into that commit.
2. CI/test workflow runs for the relevant merged commit and the acceptance tests they actually execute.
3. Current GitHub Issues and PRs, including state, labels, assignees, milestones, reviews and meaningful progress comments. Issue state is tracking context, not proof of implementation correctness.
4. User-provided local command output, screenshots or logs, labelled with the date and environment they represent.
5. This package's dated implementation/state documents, as historical context only.

A feature branch is not delivered to `main`. An open/closed issue alone does not prove implementation correctness. A successful build does not prove runtime security, migration safety or acceptance of an untested feature. A document saying “implemented” does not override contradictory code/test evidence.

### Live-status lookup procedure

When authenticated GitHub access is available:

1. Fetch the latest `main` commit SHA and timestamp.
2. Check whether `docs/project-control/CURRENT_PROJECT_STATE.md` exists on that exact `main`. If present, check its `generated_at` and `source_main_commit`; mark it **STALE** if its source commit is behind current `main`.
3. Check whether `docs/project-control/MEMBER_PROGRESS.md`, `MILESTONE_STATUS.md` and `STATUS_UPDATE_RULES.md` exist. Do not assume they exist merely because a bootstrap prompt mentions them.
4. Verify the relevant member issue, PR, merge commit, review and CI run directly.
5. Distinguish approved, planned, in-branch, merged, verified, blocked and not-evidenced work.

At the package baseline verification, the live project-control files and `.github/workflows/project-status.yml` were **not present** on `main`. See `06_SHARED_WORKFLOW/LIVE_STATUS_AUTOMATION_SPEC.md` for the proposed implementation requirements; this is a specification only.

If GitHub cannot be accessed, say so. Treat status as **STALE / UNKNOWN**, request a fresh status export or evidence, and continue to give design guidance from the approved package without inventing progress.

## C. Important superseded status statements

Older documents/snapshots can contain statements that are no longer current, including:

- v1.5 repository freeze at PR #16 (main `bcea908...`).
- v1.5 `REPOSITORY_STATE_AT_FREEZE.md` saying apps are placeholders and no Prisma schema/CI exist.
- Old status lines in the Master Architecture, ERD Approval/Schema Status, Tenant Isolation Review and early Readiness reports referring to main at `11a6860` or saying the `nuweraa` database has not been inspected.

These are historical source materials. Cross-check implementation claims against live GitHub evidence; do not treat either old snapshots or this v1.6 package snapshot as live state. The v1.5 source archives remain preserved for provenance, not as current repository snapshots.

## D. Canonical modelling vocabulary

- Tenant → Organization (1:1); identifiers are distinct and are not interchangeable.
- Organization → dynamic OrganizationUnit hierarchy → Team.
- Customer identity `User` is separate from platform identity `PlatformOperator`.
- Authorization = Role + Scope + Permission; default deny.
- Customer scopes use `RoleAssignment` + `RoleAssignmentScope`; no generic `ScopeAssignment`.
- Team Leader assignment and Member Team membership are separate historical entities.
- Physical Field → Semantic Variable → KPI Formula.
- KPI Definition, Assignment, Target, Observation, Status and Breach are separate entities.
- KPI statuses: `ON_TRACK`, `WARNING`, `CRITICAL`, `NO_DATA`, `STALE`.
- Alert lifecycle: `OPEN` → `ACKNOWLEDGED` → `RESOLVED`.
- AI is advisory. It cannot change KPI truth or execute business decisions.

## E. Terms that must not be conflated

- Tenant lifecycle is separate from Organization lifecycle and Subscription state.
- Data-quality failure/staleness is not poor KPI performance.
- `WARNING`/`CRITICAL` do not automatically mean `TARGET_MISSED`.
- A `KPIBreach` is not an `Alert`; Alert owns acknowledgement/escalation/resolution.
- Compile-time shared actor-context types are not authentication or authorization enforcement.
- API liveness is not API readiness.
- CI build success is not database migration success or security acceptance.
- User-reported supervisor/team approval is not the same as attached signed minutes/email evidence.

## F. v1.7 execution allocation overlay

For execution ownership and sequencing, read `00_START_HERE/NUWERAA_v1.7_EXECUTION_ADDENDUM.md`, `06_SHARED_WORKFLOW/ENGINEERING_OPERATING_MODEL_DATABASE_FIRST_FIVE_INTERFACES_v1.7.md` and the revised `10_EXECUTION_PLAN_2027_01_02/` documents.

The v1.7 allocation is:
1. Member 01 — sole database-definition implementation owner.
2. Member 02 — shared Authentication & Authorization implementation owner for customer `User` and platform `PlatformOperator`.
3. After the Database and Authentication Handover Gates are both accepted, Members 01–05 own Customer Super Admin, Customer Admin, Customer Team Leader, Customer Member and Control Console interface workstreams respectively.

This changes execution ownership/sequencing, not approved domain semantics or permission powers. Existing domain accountability remains with the original domain owner. Customer Super Admin and Platform Super Admin remain separate identity domains. The repository PR #74 recording this model was OPEN / not merged in the 06 December 2026 snapshot; the v1.7 package records the model as the current package execution direction, while repository-level adoption still requires normal review/merge.
