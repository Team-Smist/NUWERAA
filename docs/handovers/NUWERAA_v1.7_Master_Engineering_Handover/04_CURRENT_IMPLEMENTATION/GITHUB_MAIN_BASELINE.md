# GitHub Main Baseline — v1.6 Package Snapshot

> **Pinned, historical baseline:** This file captures repository structure and merged implementation evidence at commit `75b686815e742a65d5e516df9c5057ab2fa557bf` on 19 November 2026. The links below are commit-pinned for reproducibility. The repository's `main` may advance; always fetch live `main` before giving current implementation advice. This document is not a live GitHub mirror.

- Repository: https://github.com/Team-Smist/NUWERAA
- Visibility: Private.
- Default branch: `main`.
- Pinned commit: `75b686815e742a65d5e516df9c5057ab2fa557bf`.
- Source-code authority: this private repository, not this ZIP. The exact pinned links below reproduce the package baseline; latest implementation state must be checked against current `main`.

## Key paths

```text
apps/
  api/                 NestJS modular-monolith API
  customer-web/        React + Vite + TypeScript customer app
  control-console/     React + Vite + TypeScript platform console
packages/
  shared/              shared TypeScript contracts
prisma/
  schema.prisma        one canonical Prisma schema
  manual-invariants.candidate.sql  candidate only; do not run directly
  migrations/          initial migration not yet present in verified baseline
tests/                 three shared-contract smoke tests at this stage
docs/                  architecture, database, work distribution and verification docs
.github/workflows/     CI workflow
```

## Merged commits relevant to current implementation

- PR #32 merge: `9532450e9ad59f249ac6680de692f1d3a0838f14`.
- PR #33 merge: `0cf9ef887214c81f8e74e8c38894e6355a4fbe38`.
- PR #34 merge/current main: `75b686815e742a65d5e516df9c5057ab2fa557bf`.

## Source links pinned to this commit

- [Repository at pinned main](https://github.com/Team-Smist/NUWERAA/tree/75b686815e742a65d5e516df9c5057ab2fa557bf)
- [Prisma schema](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/prisma/schema.prisma)
- [Root package.json](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/package.json)
- [Prisma v7 config](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/prisma7.config.ts)
- [CI workflow](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/.github/workflows/ci.yml)
- [Developer guide](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/development/LOCAL_DEVELOPMENT_GUIDE.md)
- [Readiness assessment](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/architecture/IMPLEMENTATION_READINESS_AND_PARALLELIZATION_2026-11-19.md)
- [Implementation sequence](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/architecture/IMPLEMENTATION_SEQUENCE.md)
- [Database review items](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/SCHEMA_REVIEW_AND_OPEN_ITEMS.md)

## Runtime URLs

- API liveness: `http://127.0.0.1:3000/api/v1/health/live`
- API readiness: `http://127.0.0.1:3000/api/v1/health/ready` (currently expected HTTP 503 until DB and worker probes are integrated)
- Customer Web: `http://127.0.0.1:5173`
- Control Console: `http://127.0.0.1:5174`

Do not infer additional implemented routes or features from these shell apps.

## Project-status automation at the package baseline

The repository did not contain `docs/project-control/CURRENT_PROJECT_STATE.md`, `MEMBER_PROGRESS.md`, `MILESTONE_STATUS.md`, `STATUS_UPDATE_RULES.md` or `.github/workflows/project-status.yml` when this package baseline was verified. Their proposed behavior is specified in `06_SHARED_WORKFLOW/LIVE_STATUS_AUTOMATION_SPEC.md`; none is represented as implemented here.
