# API Design

## Source contracts

Use the API contract baselines in the four v1.3 role blueprints and integrate the v1.4 Control Layer requirements. The role documents define role-specific features, API behavior, authorization, standard errors, acceptance criteria and tests. The v1.4 cross-validation report explicitly states that Control Layer requirements still need integration into affected APIs.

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

The exact platform permission matrix remains CL-OPEN-02. Do not finalize protected platform endpoints before that decision and tenant transition rules are recorded.
