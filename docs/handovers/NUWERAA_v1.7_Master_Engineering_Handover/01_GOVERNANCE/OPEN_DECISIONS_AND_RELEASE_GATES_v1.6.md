# Open Decisions and Release Gates — v1.6

**Snapshot date:** 19 November 2026  
**Snapshot source commit:** `75b686815e742a65d5e516df9c5057ab2fa557bf`  
**Governing policy log:** `DECISION_LOG_D032_D052_APPROVED.md`

> **Static package snapshot:** The tables and open/closed gate statements below describe the position captured for this package on the stated date. They are not automatically updated. Re-check latest GitHub `main`, Issues, PRs and CI evidence before treating any gate or issue as currently open/closed.

## 1. Deferred or externally gated project decisions

| ID | Decision status | What remains |
|---|---|---|
| CL-OPEN-03 / D-035 | Partially resolved / deferred | Existing defaults: evidence 12 months after case resolution; audit configurable with one-year default; backups 30 days. Full category retention, legal holds, backup expiry and deletion verification remain. Irreversible tenant deletion must remain disabled. |
| CL-OPEN-06 / D-038–D-041 | Project decision closed; production verification gate | PayHere recurring approach, 7-day trial and 7-day payment grace are approved. Account-specific sandbox/live recurring, webhook, retry and reconciliation verification remains before production activation. |
| CL-OPEN-09 / D-040 | Partially resolved / deferred | Versioned plans and next-period changes without proration are approved. Exact plan names, prices, feature limits, usage limits and tax values remain configurable/not approved. Do not invent them. |
| CL-OPEN-10 / D-050 | Development baseline closed; production deferred | Production hosting, email provider, managed secrets, monitoring, deployment/restore runbooks remain to be selected and verified. |
| CL-OPEN-11 / D-052 | User-reported approval | Team reports formal supervisor/team approval; repository does not contain attached signed minutes/email. Preserve provenance; do not claim independent verification. |
| CL-OPEN-12 | Verification gate | Compile/render and visually inspect 42 legacy PlantUML source diagrams plus any new diagrams; runtime security/payment/E2E tests remain open. |

The 15 approved v1.2 decision groups remain closed; do not reopen them without an explicit project-owner request.

## 2. Database / tenant-integrity gates

- The approved v1.5 logical ERD has 81 entities, 156 relationship pairs and 10 pages. Static model checks and PDF render checks have documented PASS results.
- The Prisma draft at the pinned package baseline has 81 models, 29 enums and 180 relation mappings; 17 composite unique constraints are in the draft.
- PR #22 added 24 organization-scoped composite relation fields across 13 child models; parent composite keys include User, Team, KPIDefinition and OrganizationUnit.
- Static tenant review identifies 61 ownership-chain edges where the child has neither `organizationId` nor `tenantId` and therefore requires reviewed chain enforcement; SupportTicket has `tenantId` but needs creator-to-tenant consistency using `User.organizationId` → `Organization.tenantId`.
- `AuditEvent` must preserve actor-domain/tenant/organization consistency.
- The candidate invariant SQL is not approved for wholesale execution.
- No initial Prisma migration is present/generated/applied.
- Do not add generic triggers, RLS or tenant columns without explicit reviewed design approval.
- Migration replay and positive/negative two-tenant tests must use a separate disposable database.

## 3. Security/implementation gates

- Server-derived tenant context and customer/platform identity separation.
- Invitation activation, TOTP MFA, one-time recovery codes, session revocation and audited recovery.
- Backend/API/query default-deny Role + Scope + Permission enforcement.
- OrganizationUnit child-scope inheritance and Team-level access checks.
- Tenant lifecycle including `PENDING`, `PROVISIONING`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`; `DEACTIVATED` terminal.
- Suspended tenant: authorized, masked read-only KPI/status/target/trend and non-sensitive quality summary only; block mutations, exports, evidence, uploads and AI.
- Same-tenant positive and cross-tenant negative tests.

## 4. Release gate policy

A gate closes only when implementation is merged and corresponding tests/evidence exist. A policy decision being CLOSED does not prove its code or tests are complete. Do not claim production readiness, regulatory compliance or supervisor approval without evidence.
