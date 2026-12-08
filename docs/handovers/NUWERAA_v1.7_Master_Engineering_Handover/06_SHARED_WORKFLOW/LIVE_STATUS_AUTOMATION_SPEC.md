# GitHub-Backed Live Project Status Automation — Implementation Specification

**Specification date:** 19 November 2026  
**Repository:** `https://github.com/Team-Smist/NUWERAA`  
**Package baseline:** `75b686815e742a65d5e516df9c5057ab2fa557bf`  
**Status:** **PROPOSED / NOT IMPLEMENTED IN THIS PACKAGE BASELINE**

## 1. Purpose

Keep a durable, date-stamped project status view in GitHub without trying to edit or refresh a static ZIP every day. The ZIP remains an immutable requirements/design handover. GitHub Issues, Pull Requests, commits and CI runs remain the underlying delivery records.

## 2. Verified starting point

At the pinned package baseline, these paths were not present on repository `main`:

- `docs/project-control/CURRENT_PROJECT_STATE.md`
- `docs/project-control/MEMBER_PROGRESS.md`
- `docs/project-control/MILESTONE_STATUS.md`
- `docs/project-control/STATUS_UPDATE_RULES.md`
- `scripts/generate-project-status.mjs`
- `.github/workflows/project-status.yml`

This document does not claim that any of them has since been created. Re-check live `main` before implementation.

## 3. Intended repository artifacts

| Path | Purpose | Source / owner |
|---|---|---|
| `docs/project-control/CURRENT_PROJECT_STATE.md` | Generated high-level status, latest main SHA, generation timestamp, merged milestones, open gates and evidence links | GitHub API + status generator |
| `docs/project-control/MEMBER_PROGRESS.md` | Member issues, state, assignees, labels, recent progress notes, active PRs and acceptance evidence | Issues #24–#28, relevant PRs and CI |
| `docs/project-control/MILESTONE_STATUS.md` | Phase/release gate state with explicit evidence and accountable owner | Maintained gate definitions; completion requires merged implementation and acceptance evidence |
| `docs/project-control/STATUS_UPDATE_RULES.md` | Status vocabulary, update protocol, ownership and evidence rules | Maintainers / Team Lead |
| `scripts/generate-project-status.mjs` | Fetch GitHub records, render deterministic Markdown and avoid rewriting unchanged output | Node.js script using GitHub Actions-provided token |
| `.github/workflows/project-status.yml` | Schedule and event triggers; run generator and commit changed status docs | GitHub Actions |

## 4. Workflow triggers

Recommended triggers:

- `schedule`: daily refresh at a fixed UTC time.
- `workflow_dispatch`: manual refresh.
- `push` to `main`: refresh after code/docs changes, with generated status paths excluded from the path filter to prevent needless loops.
- `issues`: opened, edited, closed, reopened, assigned, unassigned, labeled and unlabeled events.
- `pull_request`: opened, edited, synchronize, reopened, ready-for-review and closed events.
- `workflow_run`: completion of the main CI workflow, so status can record the latest relevant check conclusion.

The workflow must tolerate GitHub event delivery order and repeated events. It must generate deterministic content and create a commit only when output changes.

## 5. Least-privilege workflow permissions

Start with the minimum permissions needed:

- `contents: write` only for committing generated Markdown.
- `issues: read` to inspect project Issues and comments.
- `pull-requests: read` to inspect PR state, reviews and merge metadata.
- `actions: read` to inspect workflow runs and jobs.

Use the repository-provided `GITHUB_TOKEN`; do not add a personal access token unless a documented technical limitation requires it and the project owner approves it. Never print tokens or secrets. Pin third-party Actions to reviewed immutable commit SHAs according to repository policy.

## 6. Evidence and status rules

- Record `generated_at` in UTC and the exact `source_main_commit` used to build the summary.
- Always obtain the latest `main` HEAD explicitly; do not assume an event payload points at the newest HEAD after concurrent updates.
- Show issue state as tracking metadata only. An open issue does not prove work has started; a closed issue does not by itself prove acceptance.
- Show PR state and merge commit separately. Feature-branch commits are not merged delivery.
- Show CI workflow conclusion and link to its run; a build pass does not prove runtime security or feature acceptance outside its test scope.
- Use the status vocabulary: `COMPLETED / VERIFIED`, `MERGED — VERIFICATION PENDING`, `IN PROGRESS`, `BLOCKED`, `NOT STARTED / NOT EVIDENCED`, `STALE / UNKNOWN`.
- Do not infer member progress from commit counts, activity timestamps or file counts.
- Do not claim a release gate is closed unless required implementation is merged and its acceptance evidence is present.
- If API retrieval fails or is incomplete, fail the workflow or prominently mark data as incomplete; never silently replace a valid status file with empty/zero results.

## 7. Loop prevention and reliability

- Ignore `docs/project-control/**` changes in the workflow's `push` path filter, while keeping manual/scheduled/issue/PR/CI triggers active.
- Write files only when generated content differs.
- Use concurrency control so concurrent events do not race and overwrite newer state.
- After any generated commit, record the source SHA separately from the generated commit SHA.
- Do not trigger an unbounded workflow chain from the status bot's own commit.
- Keep generation logs free of private user data, secrets and sensitive issue content.

## 8. Initial acceptance checklist

- [ ] All six intended paths above exist on `main` after a reviewed PR.
- [ ] Manual workflow dispatch generates the four status Markdown files.
- [ ] Daily schedule runs successfully.
- [ ] Issue updates refresh member progress.
- [ ] PR open/merge events refresh merge status.
- [ ] CI completion refreshes evidence links and conclusions.
- [ ] The generated file shows `generated_at` and `source_main_commit`.
- [ ] A stale source SHA is detectable and labelled stale.
- [ ] Re-running with unchanged inputs creates no commit.
- [ ] Failed/incomplete API retrieval cannot erase valid status with an empty report.
- [ ] No token or secret appears in generated output or Actions logs.
- [ ] A reviewer confirms status labels do not overstate implementation or release readiness.

## 9. Package and ZIP maintenance policy

Do not rebuild this ZIP every day. Refresh the ZIP only for a meaningful baseline/design change or a deliberate package maintenance release. The static `CURRENT_PROJECT_STATE.md` should remain dated and immutable within each package revision. Use the GitHub-generated status documents for day-to-day progress once the workflow has actually been implemented and verified.
