# NUWERAA Control Layer Requirements Baseline — v1.4

**Project:** NUWERAA — AI-Enabled Unified Multi-Source KPI Dashboard Platform  
**Team:** SMIST, University of Moratuwa  
**Blueprint pack:** v1.4  
**Document status:** Consolidated requirements candidate; project-user decisions captured; supervisor/team review and external verification pending  
**Scope:** Platform-side Control Console and its interaction with the existing customer application  
**Figma:** Deliberately out of scope for this requirements baseline

## 1. Purpose and versioning

This document defines the mandatory platform-side Control Layer for NUWERAA. It is an additive extension to the customer-application baseline carried forward from the corrected v1.3 package. The v1.2 decision log and v1.3 customer-role blueprints are retained as source artifacts; this pack does not silently rewrite historical decisions or claim that supervisor approval, implementation, runtime testing, or Figma parity has occurred.

The user's explicit decision makes the Control Layer a mandatory MVP module. The requirements in this document represent project-user decisions and specification recommendations clearly labelled as such. Items in §15 remain open and must not be silently resolved.

## 2. Goals and non-goals

### 2.1 Goals
- Manage customer tenants and their lifecycle from a platform-side console.
- Provision the initial customer Super Admin securely.
- Configure plans, subscriptions, trials, payment processing and access eligibility.
- Manage support cases and controlled account/MFA recovery.
- Monitor application, database, worker/scheduler health and incidents.
- Provide scoped platform audit oversight.
- Enforce tenant lifecycle and subscription access rules in backend services, APIs and data queries.
- Preserve tenant isolation, deterministic KPI truth and existing customer role boundaries.

### 2.2 Non-goals / prohibited behavior
- The Control Console is not a replacement for customer-role dashboards.
- Platform operators do not receive implicit access to customer business data.
- Tenant suspension, subscription expiry or cancellation must not delete KPI records or alter KPI calculations.
- AI must not change KPI truth, approve deletion, grant access, approve payment, or autonomously resolve customer alerts.
- No public registration for platform operators or customer users.
- No claim of full GDPR/HIPAA compliance without verified evidence. Use: “supports configurable controls relevant to regulatory requirements.”

## 3. Architecture and tenancy boundary

Preferred architecture remains:
**Control Console frontend + Customer Application frontend → NestJS modular-monolith backend / REST APIs → PostgreSQL + Prisma**, with background worker/scheduler, managed secrets and an approved configurable AI adapter where needed.

The Control Console has a separate frontend entry point or route namespace and distinct API authorization guards/policies. Shared UI components may be reused where appropriate, but platform-side permissions must never be inferred from customer-side roles.

The database may be shared. Platform control-plane records and tenant-owned records must be distinguishable. Tenant-owned records must be bound to the correct tenant context and isolated at backend/API/query level. Not every platform-wide record must carry `tenant_id`. Do not rely on frontend hiding or client-supplied tenant IDs as a security boundary. Deny by default.

## 4. Platform roles and security

### 4.1 Roles
- **Platform Super Admin:** platform-wide governance; tenant lifecycle; platform operator invitations; subscription-plan configuration; deletion approval; high-privilege platform administration.
- **Support Agent:** support-ticket triage/assignment/updates/closure and permitted recovery workflows.
- **Operations Agent:** application/DB/worker/scheduler health, incident visibility and permitted operational follow-up.

These are platform-side roles and are separate from customer-side Super Admin, Admin, Team Leader and Member.

### 4.2 Authorization
Authorization = **Role + Scope + Permission**. Permission verbs follow the project vocabulary where applicable: VIEW, CREATE, UPDATE, DELETE, EXPORT, ASSIGN, APPROVE, ADMINISTER. Apply backend/API/query authorization and deny by default. Define and test the exact permission matrix before implementation.

### 4.3 Operator identity and MFA
- Create the first Platform Super Admin through a secure one-time deployment bootstrap.
- Additional platform operators are invited; no public registration.
- Invitations are single-use and expire after 24 hours.
- All platform operators require authenticator-app TOTP MFA and one-time recovery codes.
- Never store passwords, TOTP secrets or recovery codes in plaintext.
- Recovery must be verified and audited; no operator can retrieve a user's password or TOTP secret.

## 5. Tenant lifecycle and onboarding

### 5.1 Lifecycle
Canonical tenant lifecycle:
`PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED`

Provisioning failure is a separate error/retry state, not an ordinary lifecycle state. Valid transitions and who may initiate/approve each transition must be enforced server-side and audited.

### 5.2 Onboarding data
- Company/organization name.
- Unique tenant code.
- Contact email.
- Initial customer Super Admin details.
- Selected plan.

The platform operator initiates the customer Super Admin invitation. The invited user completes password setup and MFA enrollment/verification before privileged access is granted.

### 5.3 Provisioning safety
Provisioning must be observable and retryable. A tenant must not become ACTIVE until required provisioning and authorization checks pass. Failures must be traceable and must not accidentally grant customer access.

## 6. Suspended tenant access

The user's confirmed policy is:
- Previously authorized customer data and dashboards may be read-only.
- Sensitive data must be masked or withheld.
- All mutations are blocked.
- Exports are blocked.
- Backend/API/query enforcement is mandatory.
- Tenant data, KPI observations, KPI calculations, alerts and audit history are preserved.

Read-only does not override field-level permissions or reveal data the user was not already authorized to see. Exact field/category masking rules remain open in §15. This policy is the same suspended access policy used after subscription cancellation or the expiry of the payment grace period.

## 7. Plans, subscriptions, trials and payments

### 7.1 Confirmed commercial decisions
- Payment provider: **PayHere**.
- Currency: **USD**.
- Billing frequencies: **monthly and annual**.
- Trial: **configurable**.
- Payment method collected at trial start.
- Charge at trial end only with explicit customer consent.
- Failed payment grace period: **7 days**.
- After grace expiry: suspend tenant under §6 policy.
- Manual reactivation is audited.

Live merchant eligibility and exact trial/recurring behavior must be verified with the provider and merchant account before production. Documentation-level API capability does not guarantee account eligibility.

### 7.2 Plan configuration
Platform Super Admin configures plans, feature limits and usage limits. Subscriptions are effective-dated; historical terms must not be silently overwritten. Pricing amounts and any tax/refund/chargeback rules are not invented in this baseline and remain open until explicitly approved.

### 7.3 Intended trial/payment workflow
1. Customer selects plan and monthly/annual billing.
2. System records configured trial start/end, payment method setup status and explicit consent for trial-end charging.
3. Trial entitlements apply during the configured trial.
4. At trial end, backend initiates or confirms the authorized charge using provider-supported flow.
5. Paid subscription access is granted only after verified provider payment status.
6. Failed payment triggers notifications and payment retries during the 7-day grace period.
7. If the grace period expires without verified payment, tenant becomes SUSPENDED.
8. Reactivation after suspension follows an authorized, audited process.

The exact failed-trial-payment state transition, retry schedule and customer notices must be finalized without contradicting consent or provider terms.

### 7.4 Payment integration security
- Keep merchant credentials in managed secrets; never expose them in frontend code or source control.
- Create payment requests server-side.
- Verify provider notification checksum/signature according to current PayHere documentation.
- Use verified server-side notifications as the payment-state source of truth, not browser return URLs.
- Process repeated notifications idempotently.
- Record provider references, attempts, status transitions and relevant timestamps.
- Separate PayHere retry behavior from NUWERAA's 7-day access-grace policy.
- Test provider callbacks in sandbox where supported and document live-only features.

## 8. Subscription cancellation and access

- Cancellation is recorded as a subscription action.
- Paid access continues until the already-paid billing period ends.
- At the end of that period, the tenant transitions to `SUSPENDED`.
- The §6 suspended read-only policy applies.
- Cancellation does not delete tenant data.
- Subscription state and tenant lifecycle state are distinct concepts and must not be collapsed into one field.

A separate security or policy-authorized suspension may still apply if its grounds and authorization are satisfied. Exact state-transition rules must be explicit and audited.

## 9. Tenant deactivation and deletion

Deletion is separate from suspension and deactivation.

**Confirmed rule:** permanent tenant data deletion requires Platform Super Admin approval plus retention checks. The request, decision, execution and outcome must be audited.

Required safeguards:
- Do not hard-delete as a side effect of non-payment, cancellation or suspension.
- Check retention rules and applicable holds before deletion.
- Identify records that must be retained, including required audit evidence.
- Make execution traceable and retry-safe; report partial failures.
- Preserve enough audit evidence to demonstrate who requested, approved and executed the action.

The retention duration by record category, legal/contractual hold behavior, backup expiry/deletion verification and whether independent dual approval is required remain open. Do not infer those details from the single-approval decision.

## 10. Support tickets and account/MFA recovery

- Customers can submit support tickets through the customer application.
- Control Console users with the required permissions can triage, assign, update and close tickets.
- Account/MFA recovery follows a support request, identity verification, additional approval where policy requires it, and a time-limited recovery action.
- Every recovery step and outcome is audited.
- Never expose a password or TOTP secret.
- Recovery cannot bypass role/scope authorization or create an unlogged privileged session.
- Super Admin recovery remains operator-assisted under the existing customer baseline; platform operator recovery must also be verified and audited.

The exact identity evidence, verification method, approval conditions and recovery expiry duration remain open policy items.

## 11. Platform health and notifications

The platform health dashboard covers at minimum:
- Application health.
- Database connectivity.
- Background worker and scheduler status.
- Errors and incidents.
- Relevant operational status and timestamps.

MVP notifications support in-app and email delivery with up to three retries for failed delivery. Delivery outcomes and retry attempts should be observable. Email provider and deployment configuration are unresolved environment selections.

## 12. Platform audit and customer-data access

Platform audit oversight includes platform actions and authorized tenant audit metadata, filtered by role/scope and masked where sensitive. Access to audit records must itself be auditable.

Customer business data is **default-deny** for platform operators. Any exceptional support/incident access must be explicitly authorized, scoped, time-limited and audited. A platform operator's support role does not confer general access to KPI source records, raw datasets, evidence files or customer credentials.

Platform-wide records may be tenantless. Tenant-owned records must be tenant-bound and isolated. Sensitive values must not be copied into logs unnecessarily.

## 13. Customer application gating

The customer backend checks tenant lifecycle and subscription eligibility server-side on protected requests and relevant background work.

- `ACTIVE` and eligible subscription: normal customer access, still subject to customer role/scope/permission.
- `SUSPENDED`: only the restricted read-only access in §6.
- `PENDING`, `PROVISIONING`, `DEACTIVATED`: no normal active-tenant access.
- Cancellation: paid access until paid-period end, then SUSPENDED.
- Payment failure: 7-day grace period; then SUSPENDED if still unpaid.
- Access gating must not delete records or change KPI formula/calculation truth.
- Exports must be blocked for suspended tenants.
- Authorization must be consistent across APIs, queries, jobs and export endpoints.

Precise behavior for inconsistent combinations (for example, ACTIVE tenant with expired subscription) must be implemented as an explicit transition/policy, not as an accidental side effect.

## 14. Testing and acceptance

Required test layers: unit, API/integration, security and end-to-end tests.

Minimum acceptance areas:
1. Platform role authorization and least privilege.
2. Cross-tenant read/write denial, including direct API attempts.
3. Tenant lifecycle valid/invalid transitions and audit.
4. Suspended read-only access; no mutation/export; sensitive-field masking.
5. Subscription/trial/grace/cancellation/suspension/reactivation transitions.
6. Payment signature/checksum validation, duplicate notification idempotency and provider-state verification.
7. Recovery verification, approval, expiry and audit.
8. Deletion approval, retention checks, failures and audit preservation.
9. Health/worker/scheduler status and failure reporting.
10. Database migrations and tenant isolation.
11. Customer-app guards and background/export paths.
12. Regression tests proving KPI truth is unaffected by billing/lifecycle changes.

No runtime test, provider production verification, PlantUML rendering or supervisor sign-off is claimed by this document alone.

## 15. Open decisions and external gates

These remain OPEN; no silent defaults are authorized:
- **CL-OPEN-01:** exact field/category list for suspended dashboard/data visibility and sensitive-data masking.
- **CL-OPEN-02:** complete platform Role + Scope + Permission matrix.
- **CL-OPEN-03:** deletion retention schedule by data category, holds, backup expiry and deletion verification.
- **CL-OPEN-04:** whether a separate independent approver is required in addition to Platform Super Admin approval.
- **CL-OPEN-05:** recovery identity evidence, verification method, approval conditions and expiry duration.
- **CL-OPEN-06:** PayHere merchant-account eligibility for USD recurring charges and the intended trial-end workflow in live mode.
- **CL-OPEN-07:** exact payment retry cadence, failed-trial-payment states, notifications, refunds, chargebacks and plan-change behavior.
- **CL-OPEN-08:** tenant lifecycle transition matrix for manual suspension, deactivation, subscription expiry/cancellation, successful payment and reactivation.
- **CL-OPEN-09:** exact plan prices, usage/feature limits and any tax/proration policy.
- **CL-OPEN-10:** production email provider, hosting/secrets configuration, monitoring targets and deployment runbook.
- **CL-OPEN-11:** formal supervisor/team review and approval of the consolidated v1.4 pack.
- **CL-OPEN-12:** UML compilation/rendering and visual inspection; runtime security/payment tests remain implementation gates.

## 16. Version 1.4 change summary

This pack carries forward the corrected v1.3 customer-role specifications and adds this Control Layer baseline, a Control Layer decision-log addendum, cross-validation report, architecture and lifecycle diagrams, and an updated manifest. Historical v1.2/v1.3 source documents are retained as carried-forward artifacts. The Control Layer must be integrated into affected cross-role authorization, tenant gating, database, API, UML, test and deployment specifications during implementation planning. Figma design is explicitly deferred.

**Release status:** requirements consolidated for review; supervisor/team approval and external verification pending.
