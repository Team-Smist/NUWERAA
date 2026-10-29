# NUWERAA — Approved Project Decision Log

**Version:** 1.2  
**Approval status:** 15 decision groups approved by the project owner on 2026-10-16  
**Authority:** This log is normative for the four role blueprints, canonical model, APIs, data model, workflows, tests, and embedded/extracted UML source.

## Change-control rule

The decisions below are closed for Version 1.2. Do not re-list them as open in role documents or silently change them in UI/API/database/UML work. A later change requires a versioned decision-log update and propagation to every affected blueprint. “Approved” means the requirements are approved; it does not claim implementation or deployment has already happened.

## D-01 — First Super Admin bootstrap and recovery

- Provision the first Super Admin with a one-time trusted deployment bootstrap command.
- Disable the bootstrap path after successful account creation; never provide public self-registration for Super Admin.
- Recovery is operator-verified, documented, and audit logged.

## D-02 — Invitation delivery and activation

- Use email invitations.
- Invitation token is single-use and expires after 24 hours.
- Invitation resend is rate-limited.
- Activation flow: verify token → set password → enroll TOTP MFA → activate account.
- Keep the email provider behind a configurable adapter; provider selection is deployment configuration, not a role-policy decision.

## D-03 — MFA and recovery

- Authenticator-app TOTP is mandatory for Super Admin, Admin, Team Leader, and Member.
- Provide one-time recovery codes.
- MFA recovery requires identity verification and an audit event; it must not silently disable MFA.
- Super Admin recovery is operator-assisted.

## D-04 — Admin scope and overlapping scopes

- Admin receives one or more explicit `OrganizationUnit` scopes.
- Access inherits to descendants of each assigned unit.
- Overlapping assigned scopes combine; they do not grant permissions that were not assigned.
- A protected action without an explicit matching permission is denied.
- Super Admin remains organization-wide; Team Leader remains Team-scoped; Member remains own/explicitly authorized.

## D-05 — Team assignment cardinality

- One Team Leader may have exactly one active Team assignment at a time.
- One Member may have exactly one primary active Team at a time.
- Transfers close the old active membership and create a new membership; history is retained and auditable.
- Do not delete old membership records when transferring a Member.

## D-06 — KPI DSL, status handling, targets, and versioning

- Formula DSL supports arithmetic, parentheses, and allowlisted `SUM`, `AVG`, `MIN`, `MAX`, and `COUNT` functions only.
- No unrestricted `eval()`, arbitrary code, imports, filesystem/network access, loops, or dynamic code execution.
- Formula references use semantic variables; a KPI may combine semantic variables mapped from multiple organization-owned sources.
- Every KPI assignment requires explicit target/threshold configuration with effective dates and a configuration version. No implicit target inheritance is used.
- Threshold unit, comparison operator, direction, and inclusivity must be explicit in the versioned configuration; no global threshold semantics are inferred.
- Required input unavailable → `NO_DATA`; required input outdated → `STALE`; formula execution failure is a processing error, not a business-performance result.
- `WARNING` and `CRITICAL` are not automatically `TARGET_MISSED`.

## D-07 — Data-source lifecycle, ownership, and permissions

- Data sources are organization-owned; source ownership is separate from scope-level access.
- Source access is granted explicitly to authorized scopes; absent a grant, access is denied.
- Super Admin controls connector-wide policies, credentials/secrets, final source activation, and deactivation.
- Admin may configure permitted source mappings and validation settings within scope, test connections, and request activation. Team Leader and Member cannot configure sources.
- Lifecycle: `DRAFT → TESTING → ACTIVE`, with `FAILED` and `DISABLED` also supported.
- Activation requires connection success, required mappings, valid validation configuration, explicitly configured quality thresholds, acceptable quality checks, and authorized Super Admin activation.
- Only `ACTIVE` sources feed KPI processing.
- OpenMetadata is used for raw-data profiling/validation; an enterprise catalog rollout is not a mandatory onboarding dependency.

## D-08 — Alert resolver authority and resolution rules

- Canonical lifecycle: `OPEN → ACKNOWLEDGED → RESOLVED`; direct `OPEN → RESOLVED` is prohibited.
- Member may acknowledge only explicitly permitted alerts and cannot resolve.
- Team Leader may acknowledge/escalate/resolve only within the active Team and with the corresponding permission. Use the canonical `UPDATE` permission on the Alert resource for resolution; resolution is an action, not a new permission verb.
- Admin may acknowledge/escalate/resolve only within assigned scope and with `UPDATE` permission on the Alert resource.
- Super Admin may act organization-wide subject to `UPDATE` permission on the Alert resource.
- Resolution requires a reason. If the alert marks follow-up as required, follow-up must be complete before resolution.
- `KPIBreach` is the detected event; `Alert` owns acknowledgement/resolution lifecycle metadata.

## D-09 — Escalation timeout, levels, recipients, and time zones

- Notify the assigned Team Leader immediately when the alert is created.
- If still unacknowledged after 60 minutes, escalate to the assigned Admin.
- If still unacknowledged after a further 4 hours, escalate to Super Admin.
- Use elapsed time; no business-hours calendar is applied in Version 1.2.
- Persist timestamps in UTC and display using the organization timezone.
- Escalation does not alter KPI values/statuses and does not automatically resolve an alert.

## D-10 — Root-cause categories and edits

- Seed organization-scoped categories: `Resource shortage`, `Process delay`, `Data issue`, `Quality failure`, `Skill gap`, `External dependency`, `Other`.
- Admin may add/deactivate categories. A category referenced by a record cannot be hard-deleted; deactivation preserves history.
- Team Leader records category, root-cause note, and follow-up status and may revise note/follow-up until alert resolution.
- Follow-up statuses are `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, and `COMPLETED`; an alert requiring follow-up cannot resolve until status is `COMPLETED`. Every change is audited. Member context/evidence remains contextual and is not verified root cause by itself.

## D-11 — Evidence, visibility, scanning, and retention

- Accepted types: PDF, PNG, JPG, CSV, TXT.
- Maximum size: 10 MB per file.
- Store evidence privately; enforce resource-level authorization; malware scanning is mandatory.
- Quarantine uploads until scanning passes. Failed/unknown scans remain unavailable.
- Replacing evidence creates a new version; do not silently overwrite historical evidence metadata.
- Default retention: 12 months after the related case is resolved; organization policy may configure a different period.
- Relevant comments/evidence are visible to the Member, assigned Team Leader, and authorized scoped Admin. Any broader access requires explicit permission.
- Evidence/comment input never changes deterministic KPI truth.

## D-12 — Reports, exports, limits, and links

- PDF is the summary-report format; CSV is the tabular export format.
- Super Admin: organization-wide subject to permission. Admin: assigned scope. Team Leader: active Team. Member: own/explicitly authorized data only.
- Every export requires `EXPORT`, applies scope filters and sensitive-field masking, and creates an audit event.
- Up to 10,000 rows may be generated synchronously; larger exports use asynchronous processing.
- Generated download links expire after 15 minutes.
- Scheduled email reports, advanced templates, benchmarking, forecasting overlays, and advanced cross-Team analytics remain later-phase unless separately approved.

## D-13 — Notifications and AI provider/data handling

- MVP notification channels are in-app and email.
- Retry failed delivery up to three times; preserve failure metadata for operations.
- AI provider/model is selected through a configurable adapter and approved before use.
- Record provider/model, prompt version, timestamps, scope/reference metadata, and generated-output metadata.
- Minimize input context. Never send credentials or unnecessary raw source/evidence content to AI.
- Do not persist raw AI request payloads after processing. Retain generated explanations/metadata under the related record's retention policy.
- AI output is advisory/hypothetical and never calculates, overwrites, or changes KPI truth, permissions, transfers, or alert lifecycle.

## D-14 — Deployment, backups, secrets, audit, and data retention

- Architecture baseline: frontend → modular monolith backend → PostgreSQL, plus background worker/scheduler; AI Insights may be a module/service. No mandatory Kafka, Redis, warehouse, Kubernetes, or microservice fleet without measured need.
- Daily backups; retain backups for 30 days. Perform and record restore testing.
- Audit records default to one-year retention. Sensitive mutations and exports are audited; audit history is not edited through ordinary role APIs.
- Store secrets in a secret manager or deployment-managed environment secrets; never commit credentials to source control.
- Require TLS in transit, basic health/error monitoring, and least-privilege deployment access.
- Data retention/deletion is configurable. Preserve history required to reproduce past KPI interpretation and required auditability.

## D-15 — Regulatory context and claims

- Initial deployment context: Sri Lanka, subject to legal review and any later deployment-specific jurisdiction requirements.
- Approved wording: **“supports configurable controls relevant to regulatory requirements.”**
- Do not claim full GDPR/HIPAA or other regulatory compliance without evidence and appropriate review.

## Provider/configuration selections (not unresolved policy decisions)

The following are deliberately vendor/configuration neutral in Version 1.2: email delivery vendor, AI vendor/model choice, hosting provider, secret-manager product, initial connector catalogue, and numeric quality thresholds for each individual source. Before enabling a connector/source, select the supported connector, configure its thresholds and validation rules, and pass the source activation gates. These selections do not re-open D-01–D-15 or change role permissions.

## Canonical file set

- `NUWERAA_00_Cross_Role_Canonical_Model.md`
- `NUWERAA_01_Super_Admin_Blueprint.md`
- `NUWERAA_02_Admin_Blueprint.md`
- `NUWERAA_03_Team_Leader_Blueprint.md`
- `NUWERAA_04_Member_Blueprint.md`
- `NUWERAA_Final_Cross_Validation_Report_v1.2.md`
