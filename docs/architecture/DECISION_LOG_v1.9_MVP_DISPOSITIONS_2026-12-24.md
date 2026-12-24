# NUWERAA — Project Owner MVP Dispositions (`v1.9`)

**Date:** 24 December 2026  
**Authority:** Project Owner / Team Leader / Member 01 (per `PR #92` & `D-059`)  
**Scope:** Non-breaking MVP delivery dispositions for `02 January 2027` without reopening closed `v1.2` decisions or altering canonical `v1.5` ERD models/enums.

---

## 1. `D-037-E1` — Emergency Single-Admin Recovery Break-Glass Proposal
- **Existing Decision & Rationale:** `D-037` requires two-person peer approval for `PLATFORM_SUPER_ADMIN` recovery (`PR #115`). `D037_E1_EMERGENCY_RECOVERY_ADDENDUM_PROPOSAL.md` proposed an optional single-admin break-glass path.
- **Disposition:** **DEFERRED / NOT APPROVED FOR MVP.**
- **Rationale & Security Impact:** Standard `D-037` peer recovery is implemented, tested (`auth.disposable-db.spec.ts` + Playwright E2E), and merged on `main`. Enabling single-admin break-glass weakens two-person integrity and requires explicit post-MVP security review.

## 2. `D-035` — Permanent Tenant Deletion Execution
- **Existing Decision & Rationale:** `D-042` makes `DEACTIVATED` terminal; `D-035` gates irreversible permanent deletion on retention/legal policy.
- **Disposition:** **DISABLED FOR MVP.**
- **Rationale:** `DEACTIVATED` lifecycle enforcement (`TenancyModule`, `PR #80`) satisfies MVP tenant offboarding safely without destructive DDL or cascade risks.

## 3. `D-040` — Commercial Plan Pricing, Taxes & Limits
- **Existing Decision & Rationale:** Plan pricing, tax rates, and numeric usage caps are deferred pending commercial sign-off.
- **Disposition:** **CONFIGURABLE PILOT DEFAULTS APPROVED FOR MVP.**
- **Rationale:** `D051_PILOT_MONTHLY` (`PR #81`, `PR #96`, `PR #103`, `PR #104`) uses configurable `PlanVersion` rows with `NULL` commercial price/limits, keeping PayHere USD sandbox/webhook flows testable without inventing unapproved pricing.

## 4. `D-057` — Development & Demo Email / Invitation Outbox Infrastructure
- **Disposition:** **APPROVED FOR DEV/MVP (`AuthOutbox` + `.local-auth-outbox/`).**
- **Rationale:** Durable `AuthOutbox` records and `.local-auth-outbox/` file/API delivery support deterministic Demo 02/03/04/05 invitation and recovery flows without requiring external SMTP credentials in local/CI environments. Production SMTP/transactional email remains gated under `D-050`.

## 5. `D-050` — Hosting, TLS, CORS & Production Secrets Boundary
- **Disposition:** **LOCAL / PREVIEW REHEARSAL ONLY FOR MVP; PRODUCTION DEPLOYMENT GATED ON PHASE 5.**
- **Rationale:** `d458482` (`PORT` / `0.0.0.0` / `CORS_ORIGIN`) supports Render/Vercel preview verification, while production hosting, TLS termination, and live secret rotation remain gated on Phase 5 Release Assurance.
