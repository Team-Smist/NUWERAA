# Cross-Member Dependency Register — v1.7

**Snapshot:** 06 December 2026  
**Rule:** Dependencies are delivery gates, not permission to duplicate another owner's implementation.

| ID | Producer / owner | Consumer(s) | Contract / dependency | Gate / acceptance | Current action |
|---|---|---|---|---|---|
| D-01 | M01 database | M02–M05 | Canonical schema, approved constraints, single migration history, ownership paths | Database Handover Gate | M01 complete review/replay/test evidence; other members submit DB change requests only |
| D-02 | M02 AuthN/AuthZ | M01, M03–M05 | Customer/platform actor context, MFA/session, Role + Scope + Permission, default deny | Authentication Handover Gate | Reconcile #45; agree exact type/import/guards/errors/fixtures |
| D-03 | M01 tenant/organization services | M02–M05 | Trusted tenant/organization/OrganizationUnit/Team context and lifecycle | Phase 3 security/tenancy | Consume server-derived context; no request-body authority |
| D-04 | M04 audit conventions + M01 DB/tenant integrity | All members | CUSTOMER/PLATFORM/SYSTEM AuditEvent envelope, scope coherence, transaction boundary | Audit integration | M04 owns convention/views; each domain owner emits own facts; M01 owns DB artifacts |
| D-05 | M02 data-source domain | M03 | Validated active source, semantic variable mapping and quality state | Data-to-KPI contract | #40 shared logic review; #50 runtime after gates |
| D-06 | M03 KPI engine | M04 | KPIBreach detection facts; deterministic status/period/target semantics | KPI-to-alert event contract | M03 owns KPI truth; M04 owns Alert lifecycle |
| D-07 | M04 Alert/follow-up | M01/M02/M03/M05 | OPEN → ACKNOWLEDGED → RESOLVED, mandatory follow-up, audit and notification facts | Alert runtime acceptance | Address #37 review; #48 is infrastructure only |
| D-08 | M02 shared AuthN/AuthZ | M05 Control Console | PlatformOperator login/MFA/session and platform R+S+P | Platform auth contract | M05 consumes; no duplicate platform auth |
| D-09 | M05 worker/scheduler contract | M03/M04 and API readiness | Job execution, retry/idempotency, health/readiness | Operations gate | Keep readiness fail-closed until real worker/scheduler exists |
| D-10 | M03 billing facts + M01 tenant lifecycle | M01/M05 | Subscription/payment eligibility separate from Tenant lifecycle | Billing/tenant integration | M03 owns provider/payment facts; M01 owns Tenant state transitions |
| D-11 | M05 AI adapter | M01–M04 | Authorized minimal context and validated advisory response | AI safety acceptance | No AI authority over permissions, KPI truth, transfers, alerts or tenant state |

## Contract template

Every cross-member contract records:
- Producer, consumer and accountable domain owner.
- Exact TypeScript type/interface and package import path.
- API method/path, DTOs, validation and error semantics.
- Authenticated identity domain and server-derived actor/scope context.
- Required permission and tenant/organization ownership invariant.
- Audit event and transaction boundary.
- Positive/negative fixtures and test owner.
- Compatibility/versioning and merge order.

## Current named blockers

| Blocker | Owner | Impact | Next action | Due checkpoint |
|---|---|---|---|---|
| #45 auth ownership mismatch | M01 + M02 + M05 | Duplicate platform auth risk | Update/reconcile contract so M02 owns shared AuthN/AuthZ and M05 consumes | 08 Dec |
| DB handover not accepted | M01 | Blocks database-dependent interfaces | Close DB gate evidence and obtain review | 13 Dec |
| Auth handover not accepted | M02 | Blocks secure interfaces | Close auth gate evidence and obtain review | 13 Dec |
| #50 source runtime | M02; blocked by M01/M04 | Admin source workflow unavailable | Agree grants/secrets/audit contracts; implement after gates | Re-plan after gates |
| #37 alert lifecycle review | M04 | Alert API integration blocked | Address review findings and retest | 10 Dec checkpoint |
| Worker/scheduler not integrated | M05 + affected owners | Readiness/escalation/evaluation incomplete | Agree implementation and health contract | 20 Dec checkpoint |
