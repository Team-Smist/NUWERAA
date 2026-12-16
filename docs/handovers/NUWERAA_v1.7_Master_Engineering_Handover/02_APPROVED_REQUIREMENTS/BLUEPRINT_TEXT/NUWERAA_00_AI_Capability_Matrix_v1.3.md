# NUWERAA — Version 1.3 Cross-Role AI Capability Audit and Contract

**Basis:** approved v1.2 AI boundary plus v1.3 `NUW-D-019` optional AI-assisted organization hierarchy drafting. This matrix is normative for **designing UI/API/tests**; it is **not evidence** of a working AI integration.

## Role-by-role AI coverage matrix

| AI-assisted capability | Super Admin | Admin | Team Leader | Member |
|---|---|---|---|---|
| Dashboard plain-language summary | Authorized organization-wide | Assigned permanent/active temporary authorized scope | Assigned active Team + own separately assigned KPIs only | Own/explicitly authorized information |
| Explain a deterministic KPI observation | Authorized KPI assignments | Scoped KPI assignments | Assigned Team and own personal KPI assignments | Own or explicitly authorized KPI assignments |
| Possible root-cause suggestions | Hypotheses only, broad authorized oversight | Hypotheses only, scoped oversight | Hypotheses for own Team cases; separate human root-cause record | Optional explanatory hypotheses for own authorized case only; no formal root-cause authoring |
| Basic anomaly detection insights | Organization-wide authorized patterns | Authorized scope | Own active Team/own KPI; no automatic alert/status writes | Own authorized results, if available |
| **AI-assisted OrganizationUnit/Team draft** (`NUW-D-019`) | **Propose/preview/edit/explicitly confirm** after deterministic validation | **Not authorized** in approved v1.3 | **Not authorized** | **Not authorized** |
| AI use to configure KPI formula/target, grant permissions, approve transfer, resolve alert, mutate KPI truth | **Never** | **Never** | **Never** | **Never** |

## Common AI request and response controls

1. Authenticate, require completed MFA, then authorize **each referenced entity**, time period and data field using current Role + Scope + Permission (including effective temporary Admin coverage where approved). AI does not determine authorization.
2. Pull the deterministic KPI observation/status/target/configuration version from the backend **before** calling AI; exclude unauthorized scope/other users' identities, secrets, source connection strings, raw evidence and unnecessary fields. No personal-data prompt by default.
3. Use the approved configurable AI adapter with timeout, provider error handling, opt-out/manual fallback where AI is optional, and no raw request-payload persistence. Record AI output metadata/audit as permitted by the v1.2 retention/policy decisions.
4. UI distinguishes `AI explanation — advisory / hypotheses` from `Authoritative KPI observation/status` and `Human-recorded root cause/follow-up`. Show `AI_UNAVAILABLE`, `NO_DATA`, `STALE`, empty and permission-denied states without fabricating a KPI.
5. AI outputs are untrusted content: reject instructions to mutate application state; render safely, avoid prompt injection and escalation. Do not let summaries create alerts, assign roles, approve transfers, update organization structure or mutate KPI truth directly.
6. Basic anomaly signals **do not** replace the deterministic KPI engine, KPIBreach, Alert or escalation policy; they are analysis cues requiring human verification. No new auto-remediation decision is approved.

## Organization structure draft contract (Super Admin only)

**Request:** `POST /api/v1/super-admin/organization-structure/ai-drafts` with a natural-language hierarchy description, intended organization ID derived and scoped at backend, and minimal non-sensitive organization context. `VIEW/ADMINISTER` or approved applicable Super Admin permission checks and MFA required. No backend persistence of raw AI prompts after processing under existing AI policy.

**Response (advisory):** validated-schema *proposal* with temporary client-side IDs, parent temporary IDs, unit types/names, Team proposals, limitations and validation warnings. Explicitly label AI-generated draft. Prohibit user records, permissions, source secrets, KPI mutation and arbitrary code in proposal.

**Human confirmation:** `POST /api/v1/super-admin/organization-structure/confirm-draft` requires explicitly confirmed reviewed payload and authorized actor. Validate all parent-child edges, name/organization collisions, cycles, same-organization constraints, transaction atomicity, role permission and concurrency/version checks **independently of AI**. Reject invalid proposals with field-level feedback. Save through regular audited organization-structure service. Only this authorized human action may persist the units/Teams.

**Manual fallback:** existing manual create/edit hierarchy remains fully available with AI disabled, timed out or configured unavailable; fail closed to a draft (not to a partial persistence). No AI organization proposal is a reason to bypass human approval.

## Required cross-role AI tests

| Test ID | Coverage | Expected result |
|---|---|---|
| `AI-T-01` | Super Admin/Co-Super Admin AI structure draft, manual review and confirm | Save only after explicit authorization, validation and audit |
| `AI-T-02` | AI emits cyclic, cross-org, malformed or conflicting hierarchy | Reject and preserve existing structure |
| `AI-T-03` | Admin/TL/Member call AI structure draft/confirm | Backend denial |
| `AI-T-04` | AI adapter unavailable or timeout | Manual path works; no implicit mutation |
| `AI-T-05` | AI output attempts privileged action or prompt injection | No mutation, escalation or credential disclosure |
| `AI-T-06` | Each role requests in-scope explanation/summary/anomaly | Returns advisory limited to verified authorization |
| `AI-T-07` | Each role requests out-of-scope/foreign KPI data | Denial before model call; no raw sensitive payload forwarded |
| `AI-T-08` | Team Leader own KPI vs Team KPI explanations | Ownership query and separate scope; no automatic aggregate |
| `AI-T-09` | Member requests AI root cause | Hypothesis only, no authoritative root-cause record change |
| `AI-T-10` | NO_DATA/STALE input and AI unavailable | No fabricated performance value/status; safe UI |
| `AI-T-11` | Temporary Admin coverage expires/revoked during AI request | Subsequent query/output access denied; no stale-scope disclosure |
