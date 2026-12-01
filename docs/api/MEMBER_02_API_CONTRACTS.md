# Member 02 API contracts (pre-persistence)

These shared transport shapes are exported from `@nuweraa/shared`. They are safe
to develop and test before database persistence is enabled.

- `CreateDataSourceRequest` / `DataSourceResponse`: source setup and safe output.
- `DiscoverFieldsResponse`: server-discovered physical fields only.
- `CreateQualityRuleRequest` / `ValidationRunResponse`: quality rule and result transport.
- `CreateFieldMappingRequest` / `FieldMappingResponse`: field-to-semantic-variable mapping.
- `CreateActivationRequest`, `ReviewActivationRequest`, `ActivationRequestResponse`: activation workflow.

All persisted API endpoints remain deferred until the shared migration and
trusted authenticated tenant context are available. Response DTOs must exclude
connection configuration and secret references.
