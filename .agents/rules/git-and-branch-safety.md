---
trigger: always_on
---
# Git, Branch & Secret Safety Rules

## Branch & Pull Request Workflow
- Create bounded feature branches from current `main` (e.g., `feat/member-0X-<slice>` or `fix/<scope>`).
- All changes enter `main` through reviewed pull requests; never push direct feature commits to `main`.
- Use separate branches or git worktrees when multiple agents implement independent slices in parallel.
- Never force-push, rebase shared branches destructively, `git reset --hard`, or `git clean` untracked user work.
- Preserve existing working-tree changes and untracked files unless explicitly instructed to modify or remove them.

## Secret & Environment Protection
- Never commit `.env`, database credentials, API keys (OpenAI, PayHere), TOTP secrets, private keys, or test dumps.
- Never print secret values in PR descriptions, comments, logs, or agent reports.
- Verify `.env` remains git-ignored (`git status --short --ignored -- .env`) and keep `.env.example` placeholder-only.

## PR Evidence Requirements
- Every PR must reference: affected requirement/decision IDs (e.g., D-032–D-052), accountable Member (01–05), changed packages/apps, executed test/build commands with observed results, and any database migration or security impact.
