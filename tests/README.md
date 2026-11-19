# NUWERAA Test Strategy and Test Workspace

**Repository status — 19 November 2026:** this directory is currently a README placeholder. No unit, integration, API-security or end-to-end test source files or test harness are present in main. The following is the required test scope, not a claim that tests have run.

## Required test layers

- Unit: formula parser/calculator, authorization policy helpers, lifecycle transitions, alert transitions, validation rules and adapters.
- Integration/database: Prisma migrations, PostgreSQL constraints, tenant ownership consistency and transactional behavior.
- API/security: Role + Scope + Permission, default deny, object-level access, tenant-context spoofing, IDOR/BOLA and customer/platform identity separation.
- End-to-end: invitation/MFA, tenant lifecycle, data-source activation, KPI calculation, alert resolution, reports/exports, support/recovery and Control Console workflows.

## First database-integrity acceptance suite

Use a disposable PostgreSQL database seeded with two distinct Tenants and their one-to-one Organizations. Add users, OrganizationUnits, Teams, data sources, KPI assignments, observations and alerts for both organizations.

Required cases include:
- Same-organization references are accepted.
- Cross-organization Team/OrganizationUnit, User, KPI, DataSource and actor references are rejected.
- TeamMembership and TeamLeaderAssignment cannot link a Team in one Organization to a User in another.
- DataSourceAccessGrant cannot combine a source with another organization's Unit or Team.
- Alert acknowledgement/resolution actors and Comment/Evidence owners cannot cross tenant boundaries.
- SupportTicket tenant A cannot be created by a User whose Organization maps to tenant B.
- AuditEvent tenant/organization/actor combinations follow the selected actor-domain consistency rules.

Do not test destructive migrations against the existing local nuweraa database. Its contents and migration state must be inspected first; replay the initial migration on a separate disposable database.

Record tool versions, commands, expected results, actual results and cleanup outcome. Do not claim a test passes until its execution output is retained.
