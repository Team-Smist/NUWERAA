# Member 02 shared data-source module scope

This shared module implements deterministic parsing, validation, lifecycle-gate and mapping contracts for Issue #26 / PR #40.

The following runtime work remains deliberately outside this library and must be implemented by the consuming API/services before the feature is represented as complete:

- OpenMetadata adapter implementation using `OpenMetadataProfilingAdapter`, including operational error handling. Member 02 owns normalization of successful adapter output into `DataQualityDimensionResult`; platform/infrastructure ownership and the tracking issue must be assigned by the team lead before an adapter is built. Adapter outages are operational failures, never quality failures.
- Trusted backend resolution of `DataSourceAccessGrant`, tenant context and Admin/Super Admin authorization. Client-provided IDs and booleans are not authority.
- Persistence, audit-event storage and UI/API workflows for connector testing, activation requests and final activation decisions.
- Runtime connectors: this module supplies configuration and result contracts only. CSV parsing is implemented locally; Excel, database, REST and Google Sheets execution is deferred. A future connector must return an actual `ConnectionTestResult`; moving a source to TESTING is not a successful connection test and cannot satisfy activation.
- Source-specific freshness and governed range policy configuration.

The module makes these boundaries explicit so profiling/authorization failures cannot be misreported as data-quality or KPI-performance outcomes.
