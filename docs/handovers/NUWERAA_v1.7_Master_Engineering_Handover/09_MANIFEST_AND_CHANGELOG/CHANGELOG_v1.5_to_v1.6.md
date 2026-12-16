# Changelog — v1.5 to v1.6

## v1.6 — 19 November 2026

### Added
- LLM bootstrap prompt and mandatory source precedence instructions.
- Dated Project State snapshot pinned to GitHub main commit `75b686815e742a65d5e516df9c5057ab2fa557bf`.
- Package-time implementation matrix and GitHub source links.
- Five member-specific work packs with current issue links, exact next tasks, acceptance criteria and boundaries.
- One-monorepo developer setup, PR/branch rules and shared integration contracts.
- ERD/Prisma status snapshots, tenant-isolation review and release gate checklist.
- CI and local smoke verification record.
- Local database read-only inspection evidence.
- Original user-upload source archives preserved unchanged.
- Searchable extracted original Blueprint markdown/json references.

### Updated
- At the package baseline, status reflected PR #32, PR #33 and PR #34 merges.
- Team Lead is Member 01 and owns the shared scaffold (already delivered); Member 05 now builds AI adapter and Control Console/platform operational features on that scaffold.
- Shared workspace/CI/runtime evidence captured at the package baseline supersedes the v1.5 pre-implementation freeze state.

### Removed from the active package
- Duplicate extracted `finalized_Things` folder (original user upload ZIP is preserved).
- Separate extracted `Diagrams.zip` duplicate (the exact file is already inside `finalized_Things_USER_UPLOAD.zip`).
- Obsolete 46-model Prisma draft and its reference copy; it is not canonical and must not be revived.
- Old repository state freeze and stale implementation status snapshots.
- Generated finalization HTML form and duplicate governance copies; original submitted structured answers JSON and source DOCX remain preserved.
- Application code snapshot, per the user's selected docs-only package option. Code remains in the private GitHub monorepo.

### Unchanged governance
- Original v1.4 source archives and audited work distribution DOCX are byte-preserved.
- Approved D-032–D-052 decisions and ERD-CL-01–07 remain unchanged.
- Approved v1.5 ERD remains the design baseline.
- No Prisma schema, application code, database or migration was changed as part of the ZIP packaging.


## v1.6.1 — 19 November 2026 (package maintenance revision)

### Corrected
- Replaced the ZIP's original bootstrap prompt with the corrected prompt that separates the static package baseline from live GitHub delivery status.
- Rewrote source precedence to distinguish approved design authority from live implementation evidence.
- Updated the package README, current-state snapshot warning, master-rules implementation caveat and governance status notice so no static file is represented as a daily-updated status service.
- Clarified that the pinned GitHub SHA is a reproducible historical package baseline, not necessarily the newest `main` HEAD.
- Added dated-snapshot notices to the Prisma status, tenant-isolation review, implementation matrix, member work packs, open-gates document and release checklist.
- Updated the inventory and SHA-256 manifest to cover the corrected package contents.

### Added
- `06_SHARED_WORKFLOW/LIVE_STATUS_AUTOMATION_SPEC.md`: proposed GitHub-backed live-status workflow and acceptance criteria. This is a specification, not an implemented workflow.
- `09_MANIFEST_AND_CHANGELOG/PACKAGE_REVISION_AUDIT_v1.6.1.md`: file-change and verification record for this package maintenance revision.

### Explicitly not claimed
- The GitHub repository's live status automation is not implemented or activated by this ZIP revision.
- No GitHub source code, application code, Prisma schema, migration, database or approved design decision was changed.
- Original user-upload source archives remain byte-preserved.
