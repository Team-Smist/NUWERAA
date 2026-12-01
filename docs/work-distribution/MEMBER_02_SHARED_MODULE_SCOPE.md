# Member 02 — PR #40 shared-domain scope

PR #40 is limited to deterministic, side-effect-free data-source domain logic in `packages/shared`.

## Included
- Shared data-source, connector, quality-rule, validation-summary and lifecycle contracts.
- CSV parsing and deterministic validation functions.
- D-046 validation: finite policy thresholds, required dimensions, unique rule IDs, severity-aware results and configuration-error outcomes.
- Physical-to-semantic mapping validation and allow-listed transformations.
- Activation eligibility predicate checks against source identity, validation freshness, result counts, required quality dimensions and trusted-context descriptors.
- Pure secret-redaction helper for response/log-boundary use; it is not a secret store, credential manager or authorization control.
- Unit tests and representative CSV fixtures.

## Explicitly excluded
- Connector execution, connection tests and secret/credential storage.
- OpenMetadata runtime integration.
- API controllers/services, Prisma access, persisted source grants and tenant authorization.
- Customer or platform authentication, Role + Scope + Permission enforcement, MFA or tenant context resolution.
- Persisted activation requests, Super Admin decisions and audit writes.
- Prisma schema changes, generated migrations and database integration tests.

These excluded responsibilities must use the canonical Member 01 authorization and Member 04 audit implementations. Do not add parallel services or schemas. Runtime work is tracked separately in [Issue #50](https://github.com/Team-Smist/NUWERAA/issues/50), dependent on [Issue #25](https://github.com/Team-Smist/NUWERAA/issues/25) and the approved shared persistence/audit contracts.

A passing unit suite for this package does not establish endpoint authorization, tenant isolation, persistence, audit delivery, connector execution, browser behavior or production readiness.
