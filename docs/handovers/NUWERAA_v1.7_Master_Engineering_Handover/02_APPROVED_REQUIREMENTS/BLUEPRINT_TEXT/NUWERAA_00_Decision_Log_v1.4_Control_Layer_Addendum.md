# NUWERAA — v1.4 Control Layer Decision Log Addendum

**Status:** Project-user decisions captured; supervisor/team approval pending.  
**Rule:** This addendum supplements but does not rewrite the v1.2 decision log or v1.3 addendum. Open items remain open.

## NUW-D-020 — Mandatory Control Layer
**Decision:** Control Layer / NUWERAA Control Console is a mandatory MVP module.  
**Behavior:** Separate platform-side console for tenant lifecycle, operator governance, plans/subscriptions, support/recovery, operations and platform audit. It must preserve customer-app boundaries and deterministic KPI truth.

## NUW-D-021 — Platform Roles
**Decision:** Platform roles are Platform Super Admin, Support Agent and Operations Agent with separate permissions.  
**Behavior:** First Platform Super Admin is secure one-time deployment bootstrap; additional operators are invited. All operators use TOTP MFA and one-time recovery codes; invitations are single-use and expire after 24 hours. Exact permission matrix remains open.

## NUW-D-022 — Tenant Lifecycle and Onboarding
**Decision:** Tenant lifecycle is PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED. Provisioning failure is a separate error/retry state.  
**Behavior:** Onboarding includes company name, unique tenant code, contact email, initial customer Super Admin details and selected plan. Customer Super Admin activates by invitation, password setup and MFA.

## NUW-D-023 — Suspended Tenant Access
**Decision:** Previously authorized customer data and dashboards may be read-only; sensitive data must be masked/withheld; mutations and exports are blocked.  
**Behavior:** Enforce in backend/API/query paths. Do not delete data or alter KPI truth. Exact field/category masking remains open.

## NUW-D-024 — Subscription Plans and PayHere
**Decision:** Use PayHere; USD currency; monthly and annual billing; configurable free trial; collect payment method at trial start; charge at trial end only with explicit customer consent.  
**Behavior:** Plan feature/usage limits are platform-configurable and subscriptions effective-dated. Live merchant eligibility and exact trial workflow must be verified before production. Exact prices and exception handling remain open.

## NUW-D-025 — Payment Grace Period
**Decision:** Seven-day grace period after payment failure.  
**Behavior:** Retries and notifications during grace; if unpaid at grace expiry, suspend tenant under D-023. NUWERAA grace policy is independent of provider retry defaults.

## NUW-D-026 — Subscription Cancellation
**Decision:** Paid access continues until the already-paid billing period ends.  
**Behavior:** At paid-period end, tenant becomes SUSPENDED and D-023 applies. Subscription state and tenant lifecycle state remain separate. Cancellation does not delete tenant data.

## NUW-D-027 — Tenant Data Deletion
**Decision:** Tenant data deletion requires Platform Super Admin approval plus retention checks.  
**Behavior:** Deletion is separate from suspension/deactivation; request, approval, execution and outcome are audited. Retention schedules, holds, backup expiry and independent second approval remain open.

## NUW-D-028 — Support and Recovery
**Decision:** Customer support tickets are managed in the Control Console; account/MFA recovery uses a support request, identity verification, approval where required and an audited time-limited recovery action.  
**Behavior:** Never expose passwords or TOTP secrets. Exact verification evidence, approval criteria and expiry remain open.

## NUW-D-029 — Platform Health, Notifications and Audit
**Decision:** Health dashboard covers application health, database connectivity, worker/scheduler status, errors and incidents. Notifications are in-app/email with up to three retries. Platform audit covers platform actions and authorized tenant audit metadata with role/scope filters and masking.  
**Behavior:** Customer business data is default-deny; exceptional support access must be explicitly authorized, scoped, time-limited and audited.

## NUW-D-030 — Customer Application Gating
**Decision:** Backend policy checks tenant lifecycle and subscription eligibility.  
**Behavior:** ACTIVE + eligible subscription allows normal role-scoped access; SUSPENDED allows only D-023 read-only access; PENDING/PROVISIONING/DEACTIVATED do not receive normal active access. Cancellation suspends at paid-period end; payment failure suspends after seven-day grace if unpaid. No data deletion or KPI truth alteration.

## NUW-D-031 — Control Layer Testing
**Decision:** Required test layers are unit, integration/API, security and end-to-end.  
**Behavior:** Cover roles, tenant isolation, lifecycle, subscription/payment webhooks, idempotency, recovery, deletion/retention, migrations, exports, background jobs and KPI truth preservation.

## Open decisions (not approved by inference)
CL-OPEN-01 through CL-OPEN-12 are enumerated in `NUWERAA_05_Control_Layer_Requirements_Baseline_v1.4.md` §15. Do not close these without explicit decision or verified external evidence.
