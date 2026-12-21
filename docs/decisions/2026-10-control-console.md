# Control Console decision record — 2026-10

Status: user-confirmed design direction; not a claim of external supervisor approval.

Mandatory Control Console with separate frontend, shared modular-monolith backend and PostgreSQL; platform roles separated from customer roles. Tenant onboarding/provisioning, subscription billing, verified recovery, operational monitoring and audit are in MVP scope. PayHere USD trial/recurring support requires merchant verification. Suspended tenants see only approved read-only metadata/dashboard content; deletion requires Platform Super Admin approval plus retention checks.

See `docs/control-layer/README.md` for unresolved requirements. Do not silently treat proposals as approvals.
