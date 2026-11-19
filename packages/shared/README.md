# @nuweraa/shared

Shared TypeScript contracts used by the API, Customer Web and Control Console.

Initial exports include API version, customer/platform role vocabularies,
permission verbs, backend-resolved actor context types, API error response,
pagination request and audit-event envelope.

These are compile-time contracts, not an authorization implementation.
Tenant/organization/role/scope values must be resolved by trusted backend
authentication and authorization code; never trust them from request bodies.
