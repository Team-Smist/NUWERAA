# API Design

**Status as of 19 November 2026:** API architecture and endpoint groups are documented as design requirements. The current repository does not yet contain a runnable NestJS API implementation, detailed endpoint contract set or automated API test suite.

## Source contracts

Use the API contract baselines in the four v1.3 role blueprints and integrate the v1.4 Control Layer requirements. The role documents define role-specific features, API behavior, authorization, standard errors, acceptance criteria and tests. The v1.4 cross-validation report identifies the need to propagate Control Layer requirements into affected APIs.

The platform permission policy decision is **CLOSED — D-034** in the 18 November 2026 decision log. Implementation of platform guards, scope checks and API/query tests remains required. Do not continue describing CL-OPEN-02 as unresolved.

## API architecture

- REST APIs through one NestJS modular-monolith backend.
- Separate customer and platform authorization guards/policies; never infer one role domain from the other.
- Enforce Role + Scope + Permission at controller, service and query layers.
- Derive tenant identity from authenticated server context; never trust tenant IDs supplied by the browser.
- Apply field masking and export limits server-side.
- Apply tenant lifecycle/subscription gates to APIs, background jobs and export endpoints.
- Use a common response/error/validation contract and audit sensitive mutations.
- Authorize every referenced object and data field before an AI call.

## API groups to design

**Customer:** auth/MFA/invitations; user profile and role/scope administration; organization/units/teams/memberships/transfers; data sources/mappings/quality; KPI governance/assignments/targets/observations/statuses; alerts/root-cause/follow-up; evidence/context; notifications/reports/exports; AI and audit.

**Platform:** operator auth/invitations/MFA; tenant onboarding/provisioning/lifecycle; customer-app access gating; plans/subscriptions/payments/webhooks; support/recovery cases; deletion/retention workflow; platform health/incidents; platform audit metadata and operational notifications.

## Shared contracts and implementation gate

Before dependent member APIs are implemented, define and version the authenticated actor context, tenant context, Role + Scope + Permission evaluation, common validation/error response, pagination, audit-event envelope, domain-event/notification contract, subscription-eligibility contract and AI adapter request/response contract.

The exact policy direction is recorded in D-034 and D-042; the remaining work is implementation and evidence, not reopening those decisions. The full API/runtime work remains behind the Phase 2 shared foundation and Phase 3 security/tenancy gates in [Implementation Sequence](../architecture/IMPLEMENTATION_SEQUENCE.md).
