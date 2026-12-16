---
name: security-verification
description: >-
  Adversarial security and tenant-isolation verification playbook covering Member 02 User/PlatformOperator separation, Role+Scope+Permission default deny, IDOR/BOLA, tenant spoofing, D-033 suspended masking, PayHere webhooks, AI boundaries, and AuditEvent immutability. Use during security audits and before marking features Verified.
---
# Security & Tenant-Isolation Verification (v1.7)

Execute this verification checklist before promoting any feature, handover gate, or demo to `Verified` or `Demo Ready`.

## Verification Matrix

1. **Identity Domain Separation (v1.7 Member 02 Authentication Handover Gate):**
   - Confirm customer `User` tokens/sessions cannot access `control-console` / platform routes, and `PlatformOperator` sessions cannot impersonate customer users or bypass customer authorization (`Customer Super Admin` ≠ `Platform Super Admin`).
   - Confirm invitations expire in 24h, are single-use/token-hashed, and require password + TOTP MFA; recovery actions expire in 30m (`D-037`).
2. **Default-Deny Authorization (Role + Scope + Permission):**
   - Test every endpoint with missing permission (`403 Forbidden`), cross-OrganizationUnit `ADMIN` scope, cross-Team `TEAM_LEADER` scope (`D-043`), `TEAM_LEADER` editing KPI definitions/targets, and `MEMBER` attempting alert resolution.
   - Verify `Platform Super Admin`, `Support Agent`, and `Operations Agent` boundaries (`D-034`: `Operations Agent` has no default customer business-data access; `Support Agent` cannot read secrets or bypass M01/M02 verification).
3. **Cross-Tenant IDOR / BOLA & Spoofing (Member 01 DB + Member 02 Auth):**
   - Send requests authenticated as Tenant A with Tenant B resource IDs in path/query/body (`tenantId`, `organizationId`, `kpiId`, `dataSourceId`, `alertId`, `supportTicketId`) and verify rejection (`403`/`404`) without leaking existence.
   - Confirm server ignores caller-supplied `tenantId`, `role`, `permissionCodes`, or `scope`.
4. **Tenant Lifecycle & D-033 Suspended Masking:**
   - Verify `PENDING`, `PROVISIONING`, and `DEACTIVATED` block normal customer access.
   - Verify `SUSPENDED` (and 7-day grace) allows only authorized read-only KPI/status/target/trend/quality summaries, masks personal/financial identifiers, withholds raw records/evidence/secrets, and blocks all mutations, exports, uploads, and AI calls.
5. **Billing, AI & Audit Controls:**
   - Verify PayHere webhooks reject invalid signatures/checksums and handle duplicates idempotently (`D-038`/`D-039`); browser return URLs cannot activate subscriptions.
   - Verify AI endpoints authorize *before* provider calls, pass minimized context, validate outputs, and never alter KPI truth or permissions (`D-049`).
   - Verify `AuditEvent` (`D-044`/`v1.6.1`) emits masked metadata and audit reads/exports are themselves audited.

## Evidence Output
Document every test case executed, expected vs actual HTTP/DB result, and file path of automated negative regression tests.
