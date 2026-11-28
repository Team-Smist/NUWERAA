# Member 02 shared data-source module scope

This shared module implements deterministic parsing, validation, lifecycle-gate and mapping contracts for Issue #26 / PR #40.

The following runtime work remains deliberately outside this library and must be implemented by the consuming API/services before the feature is represented as complete:

- OpenMetadata adapter implementation using `OpenMetadataProfilingAdapter`, including operational error handling.
- Trusted backend resolution of `DataSourceAccessGrant`, tenant context and Admin/Super Admin authorization. Client-provided IDs and booleans are not authority.
- Persistence, audit-event storage and UI/API workflows for connector testing, activation requests and final activation decisions.
- Source-specific freshness and governed range policy configuration.

The module makes these boundaries explicit so profiling/authorization failures cannot be misreported as data-quality or KPI-performance outcomes.
