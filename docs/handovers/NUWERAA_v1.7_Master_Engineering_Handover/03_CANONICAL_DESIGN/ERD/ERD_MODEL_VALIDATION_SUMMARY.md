# ERD Model Validation Summary

Static validation reports the approved v1.5 logical model contains 81 entities, 156 unique parent-child relationships and ten pages. The listed structural checks passed, including relationship endpoint existence, FK-parent relationship mapping, no duplicate relationship pairs, no obsolete generic ScopeAssignment entity, Tenant–Organization 1:1, separate customer/platform identity, source activation workflow, deterministic anomaly result, typed comment/evidence and separate recovery/audit records.

**Boundary:** ERD static validation is not physical database validation. It does not prove Prisma migrations, PostgreSQL constraints, application authorization, frontend behavior, workers, payment, malware scanning or E2E tests.

Pinned source: [ERD_MODEL_VALIDATION_REPORT.md](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/ERD_MODEL_VALIDATION_REPORT.md).
