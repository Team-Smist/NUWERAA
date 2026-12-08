# NUWERAA — Version 1.3 Decision Log Addendum

**Version:** 1.3 (additive; retains `NUWERAA_00_Decision_Log_v1.2.md` unchanged)  
**Decision source:** explicit project-user decisions in the conversation on 19 October 2026; the original earlier v1.3 ZIP did not contain the claimed addendum.  
**Release status:** Technically validated for review when static checks pass; supervisor/team approval is **pending**. This log records user-requested feature approval, **not** supervisor sign-off or implemented/tested software.  
**Source priority:** explicit latest project-user direction → this additive log → closed v1.2 D-01 through D-15 → current cross-role model and aligned blueprints. No historical decision group is reopened.

## NUW-D-016 — Temporary Admin Coverage

**Status:** Approved project requirement by the user, 2026-10-19 (confirmed in the current conversation).  
**Behavior:** A fully authorized Super Admin can delegate a *selected bounded subset* of an absent existing Admin's valid scope and Admin-level permissions to another distinct, active existing Admin of the same organization. The grant has UTC start/end, permitted OrganizationUnits, allowed verbs, reason, creator and audit history. Effective grant = covering Admin's own valid authority **union** the currently valid, policy-bounded temporary grant; deny anything outside the absent Admin's current actual entitlements, regardless of requested wording. Covered Admin and absent Admin must remain distinct. Do not modify either permanent RoleAssignment, impersonate an account, transfer Super Admin authority, or create another user automatically. Reject conflicts/overlap and invalid times. At/after expiry, following revocation, change of user status, or shrink of absent Admin's entitlement, re-evaluate/deny on every backend query; never rely on background job or client cache for expiration. Route Admin-level escalation to the covering Admin for covered scope during eligible active coverage, preserving the D-09 60-min plus four-hour schedule. Preserve audit and UTC timestamps.

**Affected:** canonical model, Super Admin/Admin/Team Leader contracts, alerts/escalation routing, effective authorization, AdminCoverageAssignment, UML, tests, traceability.

## NUW-D-017 — Team Leader Personal KPI Monitoring

**Status:** Approved project requirement by the user, confirmed 2026-10-19.  
**Behavior:** A Team Leader can view deterministic results for KPIs **directly assigned to their own user** on `TL-UI-021 My Performance`, with detail, history, status, target/config version, relevant data quality and advisory AI explanation. Authorized Admins can assign an approved KPI to an eligible Team Leader within scope and configure an explicit effective-dated target; Super Admin governs definitions. All TL personal KPI queries derive owner from authenticated identity and enforce VIEW plus assignment ownership. Team Leader may not edit assignment, definition, target, threshold, observation, formula or status. Empty personal assignment list is a successful empty state, **not** a failed use-case precondition. User-selected model: **separate** Team KPI vs personal TL KPI; no automatic roll-up or double-counting. A later explicit aggregation policy would require a new decision.

**Affected:** canonical model, Admin/Team Leader features/APIs/authorization/UML/positive and negative tests/traceability. Existing deterministic KPI engine remains single source of truth.

## NUW-D-018 — Co-Super Admin after Initial Launch

**Status:** Approved project requirement by the user, 2026-10-19.  
**Behavior:** The software/deployment operator creates **only the first** Super Admin through the existing one-time D-01 bootstrap. The first Super Admin configures and launches the organization. **After onboarding/launch**, an authenticated existing Super Admin may invite additional "Co-Super Admin" accounts. This is a **designation**/invitation action for an account with the same canonical `Super Admin` RoleAssignment, org-wide authority and permissions, not a fifth role, sub-admin, or reduced-scope delegation. Every activated Super Admin (including a Co-Super Admin) has the same authorization envelope and can use authorized Super Admin governance actions, including further Super Admin invitations, subject to current policy, MFA, session re-verification for sensitive actions, audit and organization boundaries. Do not use public registration. Single-use invitation expires in 24 hours; password setup and TOTP enrollment/verification required before privileged access. The operator-only deployment bootstrap and operator-assisted Super Admin recovery are **not** bypassable application actions, even by another Super Admin. Never allow silent Super Admin creation by an Admin/Team Leader/Member or AI. Deactivation/role removal of the last enabled authenticated Super Admin must be blocked to preserve an operator recovery path. Audit invitation, activation, status/role changes and sensitive actions.

**Interpretation note:** Equal Super Admin authority is an explicit user requirement; "Co-" labels identity in UI, **not** a separate weaker RBAC role. Launch gating is an onboarding condition, not a second runtime role hierarchy. No change to v1.2 first bootstrap decision.

**Affected:** canonical auth lifecycle, Super Admin invitations, invitation/role model, all role matrices, backend endpoints, UML, MFA, recovery and tests.

## NUW-D-019 — AI-Assisted Organization Structure Drafting

**Status:** Approved project requirement by the user, 2026-10-19, contingent on configured approved AI adapter availability.  
**Behavior:** On Super Admin Organization Structure setup, provide optional natural-language description → advisory structured `OrganizationUnit`/Team hierarchy **proposal**. AI has no direct write/approval/role/permission authority. The Super Admin previews, edits and explicitly confirms the proposed structure. Backend validates organization boundary, parent-child references, no cycles, allowed unit/team types, duplicates and authorization before persisting it in a single auditable user-initiated transaction. Never make structure creation depend on AI; provide manual builder and AI-unavailable fallback. Minimize and authorize context sent to the AI adapter; no credentials or unnecessary personal information. Clear label `AI-generated draft — requires Super Admin review`; reject hallucinated/invalid units. Existing dynamic organization hierarchy remains canonical.

**Affected:** Super Admin blueprint/UI, backend proposal and save contracts, AI boundaries, structure diagrams, test inventory, cross-role AI matrix.

## Not new role-policy decisions — clarification/coverage only

- **Mandatory MFA:** D-01/D-02/D-03 unchanged: invitation/first bootstrap → password/enrollment → authenticator-app TOTP verify → allowed session; one-time recovery codes, verified and audited recovery; privileged Super Admin recovery remains operator-assisted. Users do not toggle MFA off. Additional walkthrough is explanatory.
- **AI across all four roles:** D-13 capabilities remain dashboard summaries, KPI explanation, possible root-cause hypotheses, basic anomaly detection, subject to role/scope/permission, minimal context, advisory labeling and human action. Reconcile role UI/APIs/tests so no approved capability is silently omitted; optional UI delivery is governed by current permissions and data availability, not an AI power expansion.
- **Version 1.3 release label:** `Technically validated — supervisor/team approval pending`, **only** when documentation/checksums/UML static checks have been verified. Never claim deployment, tests of runtime security, or supervisor approval without evidence.

## Unresolved deployment selections (not policy approvals)

Select the approved AI adapter/provider, email provider, hosting/secrets implementation, first-run operator runbook and source-specific data-quality thresholds before dependent implementation. These settings do not create new roles or modify the approved decisions.
