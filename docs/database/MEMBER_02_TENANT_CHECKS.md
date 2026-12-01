# Member 02 service tenant checks

These checks are required at the API/service boundary until the shared schema
review chooses any additional database-level enforcement. A client-supplied
tenant or organization identifier is never authority; use the server-resolved
customer actor context.

| Operation | Required service checks |
| --- | --- |
| Read/update/disable/test a source | Query `DataSource` by both `id` and `actor.organizationId`; return not found if it is outside the organization. |
| Create source/rule/field/mapping/activation request | Use `actor.organizationId` and `actor.actorId`, never request-body ownership identifiers. |
| Create quality rule or validation run | The referenced source must belong to the actor organization; every result rule must belong to that same source. |
| Discover fields | The source must belong to the actor organization; only server-side discovery writes `PhysicalField` records. |
| Create mapping | `PhysicalField -> DataSource.organizationId` and `SemanticVariable.organizationId` must both equal the actor organization. |
| Create access grant | Source, target OrganizationUnit/Team, and granting RoleAssignment must all resolve to the same organization; exactly one target scope is allowed. |
| Request activation | Source and selected validation run must match, be organization scoped, and the run must have `overallStatus = PASSED`. |
| Approve activation | Actor must be trusted `SUPER_ADMIN` with `APPROVE`/`ADMINISTER`; request must be pending; validation must still pass; update request and source in one transaction. |

Secrets are write-only API inputs. `connectionConfig` and `credentialSecretRef`
must not be returned by list, read, create, update, activation, error, audit or
log responses.
