# Member 01 Work Pack — Database Sole Owner, Tenant Foundation & Customer Super Admin

**Execution model:** NUWERAA v1.7  
**Tracking issue:** [#25](https://github.com/Team-Smist/NUWERAA/issues/25)  
**Primary owner:** Member 01 / Team Lead

## Phase A — sole database implementation ownership

Member 01 is the sole implementation owner for all database-definition and database-change artifacts across NUWERAA:

- The one canonical `prisma/schema.prisma`.
- Models, enums, relations, indexes, composite keys and constraints.
- Approved invariant SQL and database-level ownership/tenant-integrity enforcement.
- The single ordered Prisma migration history and generation/application procedure.
- Shared database seed/fixture mechanisms.
- Database validation, migration replay infrastructure and database-specific test infrastructure.
- Database documentation, schema/data dictionary and migration handover.

Members 02–05 must not independently edit schema, migrations, invariant SQL or shared DB fixtures. They submit a database change request containing business reason, workflow, proposed shape, ownership path, compatibility impact and tests. Member 01 implements only after required review/approval.

### Database handover tasks

1. Refresh live `main`, schema, migration directory, open PRs and local worktree state.
2. Reconcile canonical v1.5 ERD with current Prisma implementation and approved decisions.
3. Review merged PRs #61–68 and current PR #69; do not redo already merged work.
4. Complete remaining ownership/tenant/audit integrity review, including concurrency evidence.
5. Confirm schema blockers and ownership enforcement are reviewed/approved.
6. Maintain one schema and one migration history; generate/apply only after approval.
7. Replay the migration only on a disposable PostgreSQL database.
8. Run same-tenant positive and cross-tenant negative tests.
9. Record exact commands, DB identity, output, CI and review evidence.
10. Obtain project-owner/authorized reviewer acceptance of the Database Handover Gate.

**Acceptance:** canonical reconciliation; approved invariants; disposable replay; relevant positive/negative and concurrency tests; no changes to existing `nuweraa`; explicit limitations; accepted handover.

## Phase A — tenant foundation and coordination

- Own Tenant, Organization, OrganizationUnit and Team domain services/lifecycle within the approved model.
- Coordinate SupportTicket and AuditEvent tenant/organization consistency with Members 02 and 04.
- Agree DB persistence requirements with Member 02 for AuthN/AuthZ, and with Members 03–05 for their domains.
- Do not duplicate Member 02's authentication implementation.
- Preserve separate customer `User` and platform `PlatformOperator`.
- Never trust caller-supplied tenant IDs, roles, permissions or scopes.

## Phase B — Customer Super Admin interface (after both handover gates)

Build the Customer Super Admin experience inside the existing `apps/customer-web`:

- Tenant/organization overview where customer-visible and approved.
- Organization structure and governance workflows permitted to Customer Super Admin.
- Customer user administration and invitations according to approved role powers.
- Organization-wide authorized KPI/source/alert/report visibility as required by the approved blueprint.
- Real API, persistence, backend authorization, tests and browser evidence.

**Identity warning:** Customer Super Admin is a customer `User` role. Platform Super Admin is a `PlatformOperator` role in Control Console. Never conflate them.

## Dependencies and interfaces

- Member 02 owns shared AuthN/AuthZ and supplies the trusted actor context.
- Member 04 owns AuditEvent conventions/views; Member 01 owns tenant/organization coherence and database implementation.
- Members 02–05 submit database change requests to Member 01.
- Team Lead coordinates the integrated application and release evidence.

## Status checkpoints

- Database Handover Gate: OPEN in the 06 Dec snapshot.
- Customer Super Admin full-stack interface: gated / not accepted as started.
- Blockers: remaining DB gate evidence; M02 auth contract and implementation; #45 ownership reconciliation.
