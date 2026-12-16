# 15-Demo Ownership and Delivery Matrix — v1.7

| Demo | Lead owner | Supporting members | Phase / gate | Integrated proof |
|---|---|---|---|---|
| 01 — Application Shell & Runtime Health | M05 | M01, M02 | Phase A foundation | Both apps + truthful health |
| 02 — Customer Identity, Session & MFA | M02 | M01, M04 | Phase A; Auth gate | Customer invite/password/MFA/session |
| 03 — Platform Operator Identity & MFA | M02 | M01, M05, M04 | Phase A; Auth gate | PlatformOperator MFA and Control Console |
| 04 — Tenant / Organization Onboarding | M01 | M02, M03, M05 | After DB/Auth gates | Tenant → Organization → initial invitation |
| 05 — User Invitation & Team Membership | M02 | M01, M04 | After DB/Auth gates | Invite → activate → team membership |
| 06 — Data Source Registration | M02 | M01, M04 | After DB/Auth gates | Persisted source + real validation |
| 07 — Data Upload & Quality Validation | M02 | M01, M04 | After DB/Auth gates | Import batch + quality report |
| 08 — Semantic Field Mapping | M02 | M01, M03 | After DB/Auth gates | Versioned approved semantic mapping |
| 09 — Deterministic KPI Calculation | M03 | M01, M02 | After DB/Auth gates | Deterministic persisted KPI result |
| 10 — Role/Scope-aware KPI Dashboard | M03 | M01, M02, M04 | After DB/Auth gates | Four role scopes via real API |
| 11 — Alert Creation & Acknowledgement | M04 | M01, M02, M03 | After DB/Auth gates | Breach-driven persisted Alert + ack |
| 12 — Follow-up & Mandatory Resolution | M04 | M01, M02, M05 | After DB/Auth gates | Mandatory follow-up + real scheduler |
| 13 — Reports & Audit Evidence | M04 | M01, M02, M03, M05 | After DB/Auth gates | Scoped report + audit + expiry |
| 14 — Control Console Operations & Platform Health | M05 | M01, M02, M04 | After DB/Auth gates | Platform operations + truthful health |
| 15 — Integrated End-to-End MVP Demonstration | Team Lead | All | Final integrated gate | Repeatable end-to-end browser journey |

## Workload warning

Member 02 carries shared AuthN/AuthZ plus data-source domain and Customer Admin interface. This is a material capacity risk. The project owner must explicitly approve any reallocation; do not silently drop authentication or data-source responsibilities.

## Release gate rule

A demo may be shown as a prototype before its dependencies are accepted, but it must be labelled non-acceptance. It becomes Verified only after the real backend/persistence/security/tests and browser checks pass. It becomes Demo Ready only after the integrated journey is repeatable.
