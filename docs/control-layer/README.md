# NUWERAA Control Console — Implementation scope

The Control Console is a **mandatory MVP module** with a separate React frontend and a shared NestJS modular-monolith backend.

## Decided
- Platform roles: Platform Super Admin, Support Agent, Operations Agent, each with separate permissions.
- Operator onboarding: secure one-time bootstrap followed by invitations; TOTP and recovery codes required.
- Tenants: PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED; provisioning failure handled separately.
- Tenant suspension: restricted metadata/dashboard reads only; no mutations, exports or sensitive data.
- Subscription: configurable monthly/annual plans, trial, USD and PayHere recurring billing, 7-day payment failure grace period.
- Account recovery: verified support ticket, approval when required, time-limited action, audit.
- Tenant deletion: requires Platform Super Admin approval and retention checks, independent of deactivation.
- Tenant and subscription eligibility checked server-side; customer KPI truth is never changed by billing or AI.
- Platform support access is deny-by-default, scoped, time-limited and audited.

## Open — do not invent approvals
- Fine-grained operator permission matrix; allowed suspended-dashboard fields.
- Tenant deletion retention schedules/holds and verification.
- Refund, chargeback, cancellation and plan-change behavior.
- PayHere USD recurring/live merchant eligibility and trial implementation details.
- Deactivation access rules and complex lifecycle transitions.
- Final tenant/customer ownership and schema contracts for Version 1.3.

**Not yet implemented:** authentication, bootstrap, payments, authorization, tenant provisioning, support flows. The current repository foundation must not be deployed as a real SaaS system.
