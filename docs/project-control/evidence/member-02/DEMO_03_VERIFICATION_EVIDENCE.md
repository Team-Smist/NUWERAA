# DEMO_03 — Platform Operator Identity & MFA Verification Evidence

**Date:** 22 December 2026
**Owner:** Member 02
**Branch:** `feat/member-02-demo-03-platform-identity`
**Scope:** DEMO_03 Control Console auth/navigation coverage, disposable PostgreSQL regression coverage for platform MFA/recovery/audit, and live Chromium verification against the Control Console + API.

No Ring-0 files (`prisma/**`, `tests/database/**`, `.github/workflows/**`, `docs/source-of-truth/**`, `docs/handovers/**`, `scripts/verify-*.mjs`, root scripts) were modified.

## 1. Delivered Changes

- `apps/control-console/src/components/PlatformAuthPanel.tsx`
  - Added optional `mode` prop (`SIGN_IN` default, `INVITE_REDEEM`, `RECOVERY_REDEEM`) using exported `PlatformAuthEntryMode`.
  - Session-expired/revoked banner now includes explicit re-authentication guidance.
- `tests/control-console-platform-auth-ui.test.mjs`
  - Added 9 Control Console SSR/unit tests covering sign-in/invitation/recovery screens, session expiry/revocation hints, identity-domain mismatch guidance, role navigation boundaries, operator invitation form/role matrix, API wrappers, session probe states, and session invalidation codes.
- `apps/api/src/auth/auth.disposable-db.spec.ts`
  - Added DEMO_03 assertions for active `PlatformOperator` password login → TOTP challenge, pre-MFA token isolation (`MFA_CHALLENGE_REQUIRED`), post-logout recovery-code challenge with replay rejection, and persisted platform `AuditEvent` actions.
- No shared auth contract, Prisma schema/migration, or backend endpoint shape changes were made.

## 2. Automated Verification Results

| Command | Result |
|---|---|
| `npm run typecheck` | PASS (shared, api, control-console, customer-web workspaces) |
| `npm run build` | PASS (shared, api, control-console Vite production build, customer-web) |
| `npm test` | PASS — Jest: `Test Suites: 18 passed, 2 skipped` (`Tests: 184 passed, 4 skipped`); `node --test`: `101 passed, 12 skipped, 0 failed` |
| `NUWERAA_TEST_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:55432/nuweraa_demo03_test" npx jest --config apps/api/jest.config.js apps/api/src/auth/auth.disposable-db.spec.ts --runInBand` | PASS — `1 suite passed`, `4 tests passed` against disposable PostgreSQL 18 with both migrations applied |
| `node scripts/verify-security-policy.mjs` | PASS — 134 source files, 10 controllers checked |

The disposable DB test target `nuweraa_demo03_test` was created separately from `nuweraa`; the shared Postgres container was `nuweraa-demo02-pg` on `127.0.0.1:55432`.

## 3. Live Browser Verification

Environment:

- Fresh disposable database `nuweraa_demo03_live_test` with both migrations applied via `prisma migrate deploy --config prisma7.config.ts`.
- API built from `apps/api/dist/main.js` on `http://127.0.0.1:3000`.
- Control Console Vite dev server on `http://127.0.0.1:5174`.
- Chromium from `mcr.microsoft.com/playwright:v1.52.0-noble` (Chromium 1169), headless, `--network host`, driven by a real Playwright script.

Verified flow:

1. Platform bootstrap accepted with one-time secret (`HTTP 201`) and returned MFA enrollment challenge.
2. Root Platform Super Admin signed in through the Control Console UI, extracted the manual TOTP key, completed TOTP enrollment/verification, received 8 recovery codes, continued to the console, and saw `PLATFORM_SUPER_ADMIN`.
3. Root issued a platform invitation for a `SUPPORT_AGENT` via the Platform operators panel. The raw `pinv_...` token was found only in the file outbox (`PLATFORM_INVITATION-*.json`), not in the HTTP response.
4. A fresh browser context redeemed the invitation through the activation UI, enrolled TOTP MFA (8 recovery codes), reached the console as `SUPPORT_AGENT`, saw the Tenant operations navigation item, and did not see operators or subscriptions navigation.
5. Root signed out via the UI and returned to the Platform Operator sign-in screen.

Screenshots:

- [Root sign-in](01-root-signin.png)
- [Root authenticated console](02-root-control-console.png)
- [Root invitation issued](03-root-operator-invitation.png)
- [Support Agent authenticated console](04-support-control-console.png)
- [Root after logout](05-root-after-logout.png)

## 4. Notes and Limitations

- The disposable auth Jest spec must be run against its own disposable URL; running every DB-backed Jest suite concurrently against one shared URL causes competing `DROP DATABASE` setup failures unrelated to these changes.
- Node emitted the existing `v22.23.4` versus `>=24` engines warning; all commands above completed successfully.
- The live browser run used the existing sandbox Chromium container; no claim is made about Windows-host browser execution or external CI.
