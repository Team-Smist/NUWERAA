# Integrated MVP Scope — 02 January 2027 (v1.7)

## Demonstration objective

Demonstrate one coherent NUWERAA application using the existing Customer Web, Control Console, NestJS API, shared packages and PostgreSQL persistence. The five interface workstreams are role experiences within the two existing frontends, not separate products.

## Preconditions

- Database Handover Gate accepted (Member 01).
- Authentication Handover Gate accepted (Member 02).
- Customer `User` and platform `PlatformOperator` remain separate.
- Backend Role + Scope + Permission, default deny, MFA, server-derived tenant/scope and audit are enforced.
- All DB integration uses the approved schema and disposable test environment; existing `nuweraa` DB is preserved.

## A. Customer Super Admin — Member 01

- Customer identity signs in through the customer auth domain and completes MFA.
- Views and manages organization-wide customer governance within approved role powers.
- Performs approved customer user administration/invitations.
- Views authorized organization KPI/source/alert/report information.
- Tenant lifecycle and platform-wide provisioning remain Control Console / Platform Super Admin operations; do not grant customer Super Admin platform privileges.

## B. Customer Admin — Member 02

- Admin sees only assigned OrganizationUnit scopes and authorized descendants.
- Manages users/teams/organization operations permitted by the approved blueprint.
- Configures organization-owned data sources and access grants.
- Reviews validation, mapping and quality states.
- Requests source activation; Super Admin final decision follows approved workflow.
- Only ACTIVE, fully validated sources and approved mappings feed KPI processing.

## C. Customer Team Leader — Member 03

- Sees only assigned Team KPI/performance views.
- Views KPI assignments, explicit effective-dated targets, observations, status and trends.
- Uses Team Leader-authorized workflows only; cannot edit KPI definitions/formulas/targets/thresholds or create users/Teams.
- Sees authorized alert/follow-up/report context.

## D. Customer Member — Member 04

- Sees own/authorized KPI and assigned work.
- Sees alerts and acknowledges only where permitted.
- Adds context/comments/evidence and views root cause/follow-up where authorized.
- Cannot resolve alerts.
- Cannot alter KPI truth, targets or role/scope.

## E. Control Console — Member 05

- Platform operator signs in using `PlatformOperator` and required MFA through Member 02's shared auth capability.
- Platform Super Admin, Support Agent and Operations Agent see separate authorized scopes.
- Tenant lifecycle and platform operations are available only to authorized platform roles.
- API/database/worker/scheduler health and incidents reflect real checks.
- Allowlisted operational actions are authorized and audited.
- AI remains advisory and safe-fails.

## Cross-domain workflow

1. Authorized platform workflow creates a PENDING Tenant.
2. Provisioning attempt is persisted and observable; successful provisioning creates Organization and approved initial structure.
3. Customer invitations and activation occur through the customer identity domain.
4. Admin configures and validates a source; only active/approved sources feed mapping and KPI.
5. Semantic variables feed restricted deterministic KPI calculation with explicit target.
6. Dashboard displays ON_TRACK/WARNING/CRITICAL/NO_DATA/STALE accurately.
7. KPIBreach is detected; Alert workflow owns OPEN → ACKNOWLEDGED → RESOLVED.
8. Resolution requires authorization, reason and mandatory completed follow-up.
9. Audit events are inspectable by authorized roles; reports/exports respect scope and masking.
10. AI may explain authorized KPI context only; it cannot mutate truth or resolve alerts.

## Demo acceptance

- [ ] Fresh environment setup reproducible.
- [ ] Customer Web and Control Console run.
- [ ] Platform and customer identity separation proven.
- [ ] MFA and session behavior proven.
- [ ] Tenant/organization workflow uses real API and persistence.
- [ ] Role/scope and cross-tenant negative tests pass.
- [ ] Source validation/mapping and ACTIVE gate are real.
- [ ] KPI observations/statuses persist and dashboard is real.
- [ ] Alert lifecycle and mandatory follow-up work.
- [ ] Audit trail can be inspected by authorized role.
- [ ] Worker/scheduler behavior is real or explicitly limited.
- [ ] Reports/exports respect scope/masking/expiry where included.
- [ ] AI is advisory with safe fallback.
- [ ] No critical security/data-integrity defect remains open.
- [ ] Known limitations are disclosed.

A checked item requires linked evidence. The checklist starts unchecked.
