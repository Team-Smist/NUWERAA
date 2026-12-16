# Member 04 Work Pack — Alert/Follow-up/Audit Domain & Customer Member Interface

**Execution model:** NUWERAA v1.7  
**Tracking issue:** [#28](https://github.com/Team-Smist/NUWERAA/issues/28)  
**Primary owner:** Member 04

## Existing domain accountability

Member 04 retains ownership of:

- Alert workflow and transition rules.
- Root-cause and mandatory follow-up workflows.
- Escalation and in-app/email notifications.
- Report/export workflow and masking.
- AuditEvent conventions/views and audit-facing workflows.

Each domain owner emits audit facts for their own mutations. Member 04 owns the shared event convention and audit views; Member 01 owns database implementation and tenant/organization integrity; Member 02 supplies trusted actor/auth context.

## Current PR position

- PR #37 is OPEN / not merged. It adds a shared Alert lifecycle helper and 14 tests but has a Changes Requested review. Findings include public export, tenant isolation, inherited Admin scope, Member acknowledgement policy, missing authorization tests and clear API persistence/audit requirements. Address review findings before merge.
- PR #48 is OPEN / not merged. It exposes canonical Alert and FollowUpRecord Prisma delegates and has an approval recorded, but it is infrastructure only; it adds no routes, authorization, lifecycle persistence or audit transaction.
- PR #69 is an open database/audit integrity increment; coordinate with Member 01 and do not duplicate SQL/schema ownership.

## Work before handover gates

- Resolve the shared lifecycle helper review within the approved model.
- Define exact Alert API/audit/notification contracts with Members 01–03.
- Prepare transition, scope, follow-up, escalation and audit test matrices.
- Do not build a parallel auth or audit service.
- Keep database-dependent API integration gated until trusted actor context, schema and audit contracts are accepted.

## Phase B — Customer Member interface (after both gates)

Build inside existing `apps/customer-web`:

- Personal/authorized KPI views.
- Assigned KPI and observation details.
- Alert list/detail and acknowledgement only where permitted.
- Root-cause/follow-up visibility, comments/context and evidence submission according to approved permissions.
- In-app notifications and permitted personal workflows.
- Real API/persistence, backend authorization and browser evidence.

Member users cannot resolve alerts. Alert resolution requires authorized Team Leader/Admin/Super Admin scope, non-empty reason and mandatory completed follow-up. Customer Member UI must not expose controls that imply unapproved authority; backend remains authoritative.

## Domain acceptance

- Exact lifecycle OPEN → ACKNOWLEDGED → RESOLVED; reject direct OPEN → RESOLVED.
- Persist transitions, actor IDs and UTC timestamps.
- Require completed follow-up and resolution reason.
- Transactionally persist state change and required audit event.
- Enforce role, tenant and scope in API/service/query boundaries.
- Escalation uses UTC elapsed time and idempotent worker/scheduler behavior.
- Notifications retry no more than approved policy allows.
- Reports/exports apply scope/masking, 10,000-row sync boundary, async above boundary and 15-minute link expiry.
- Suspended tenant blocks exports/private evidence.
- Disposable PostgreSQL integration and real browser workflow verified.

## Boundaries

Do not alter KPI truth, create a second breach lifecycle, edit schema/migrations/invariant SQL, duplicate authentication or create a competing AuditEvent model.
