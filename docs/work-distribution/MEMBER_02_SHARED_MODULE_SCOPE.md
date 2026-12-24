# Member 02 shared data-source module scope

This shared module implements deterministic parsing, validation, lifecycle-gate and mapping contracts for Issue #26 / PR #40.

The following runtime work remains deliberately outside this library and must be implemented by the consuming API/services before the feature is represented as complete:

- OpenMetadata adapter implementation using `OpenMetadataProfilingAdapter`, including operational error handling.
- Trusted backend resolution of `DataSourceAccessGrant`, tenant context and Admin/Super Admin authorization. Client-provided IDs and booleans are not authority.
- Persistence, audit-event storage and UI/API workflows for connector testing, activation requests and final activation decisions.
- Source-specific freshness and governed range policy configuration.

The module makes these boundaries explicit so profiling/authorization failures cannot be misreported as data-quality or KPI-performance outcomes.


## OpenMetadata Profiling Boundary
- **Internal validation (`validator.ts`)**: Executes deterministic, in-memory D-046 rule checks (Completeness, Validity, Duplicate, Freshness, Range) on tabular row inputs and returns `SourceValidationRunSummary`.
- **OpenMetadata adapter (`OpenMetadataProfilingAdapter`)**: Contract-only interface in this PR. Adapter implementations must normalize external profiling results into `DataQualityDimensionResult[]` and surface adapter/network/infrastructure errors separately from data-quality failures.
- **Deferred tracking**: Runtime OpenMetadata adapter implementation is deferred to a follow-up PR (Owner: Member 02, Dependency: OpenMetadata service & API integration).

## Connector Runtime Boundary
- **Included in this PR**: Discriminated union connector configuration contracts (`connectors.ts`) and RFC 4180 CSV parsing (`parseSimpleCsv`).
- **Deferred runtime connectors**: Live database, REST API, Excel, and Google Sheets connector execution, credential resolution, and connection-test orchestration are deferred to follow-up API/runtime work (Owner: Member 02, Dependency: Member 01 secret-management & auth boundaries).


## Deferred operational implementation and ownership

The shared package exports deterministic contracts and pure validation/mapping helpers only. It does not establish runtime authorization, persistence, secret custody, connector execution, activation workflow persistence, audit writes, or OpenMetadata profiling. These are explicitly tracked in [Issue #50](https://github.com/Team-Smist/NUWERAA/issues/50), owned by Member 02 and blocked on Member 01 Issue #25 plus the canonical Member 04 audit boundary. The current PR must not be represented as completing those runtime capabilities.