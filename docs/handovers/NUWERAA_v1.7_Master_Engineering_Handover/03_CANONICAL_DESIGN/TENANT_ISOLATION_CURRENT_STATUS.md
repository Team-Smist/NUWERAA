# Tenant Isolation Integrity — Package-Time Review Snapshot

> **Static review snapshot:** This document summarizes the design review captured at package commit `75b686815e742a65d5e516df9c5057ab2fa557bf` on 19 November 2026. It is not a live vulnerability report, runtime test report or daily-updated status. Re-check the latest schema, code, ownership-chain work, PRs and tenant tests before stating current progress.

## Static findings

- The first composite-tenant relation slice from PR #22 contains 24 relation fields across 13 child models.
- The review identified 61 ownership-chain relation edges whose child table has neither `organizationId` nor `tenantId`; enforcement needs to follow the parent ownership path or a separately approved model change.
- `SupportTicket` contains `tenantId` but must verify that its customer creator's `User.organizationId` resolves through `Organization.tenantId` to the same tenant.
- `AuditEvent` carries both tenant and organization references; the actor domain/identity and tenant/organization coherence rules require explicit checks.

## Required work

1. Create an ownership-chain matrix for every relevant parent-child relation in the 156-pair register.
2. For each edge record: child, parent, FK, ownership chain, server authorization check, DB enforcement, tests, owner and disposition.
3. Preserve the 24 existing composite relations and verify generated FK SQL once a migration is produced.
4. Coordinate SupportTicket with Member 02 and AuditEvent with Member 04.
5. Do not add tenant columns, generic triggers or RLS without reviewed design approval.
6. Prove same-tenant positive and cross-tenant negative cases against disposable PostgreSQL.

This is a static design review, not proof of a runtime exploit or a tested PostgreSQL vulnerability. No initial migration or runtime tenant tests have been completed.

Pinned detailed source: [TENANT_ISOLATION_INTEGRITY_REVIEW.md](https://github.com/Team-Smist/NUWERAA/blob/75b686815e742a65d5e516df9c5057ab2fa557bf/docs/database/TENANT_ISOLATION_INTEGRITY_REVIEW.md).
