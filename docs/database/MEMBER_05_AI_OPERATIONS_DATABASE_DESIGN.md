# Member 05 – AI and Operations Database Design

**Project:** NUWERAA – AI-Enabled Unified Multi-Source KPI Dashboard Platform
**Team:** SMIST
**Member:** 05
**Branch:** `feature/member-05-control-console-operations`
**Status:** Initial Design – Pending Team Review

---

## 1. Purpose

This document identifies the database requirements for Member 05's AI Insights, platform operations, audit integration, and operational monitoring responsibilities.

The existing canonical Prisma schema will be reused wherever possible. New database entities or modifications will only be proposed after reviewing the existing design and obtaining the required team approval.

## 2. Existing Database Entities

| Entity | Responsibility |
|---|---|
| AIInsight | Stores generated AI insight information |
| AIInsightObservation | Links insights to KPI observations |
| AIInsightAnomaly | Links insights to anomaly detection results |
| AIInsightAlert | Links insights to alerts |
| AuditEvent | Stores auditable system and user actions |
| PlatformOperator | Stores platform operator information |
| PlatformRoleAssignment | Assigns platform roles |
| PlatformRoleAssignmentScope | Defines platform role scopes |
| OperationalIncident | Stores operational incidents |
| IncidentUpdate | Stores incident updates |
| Tenant | Represents platform tenants |

## 3. AI Insight Requirements

The AI integration must:

- Support configurable AI providers through an adapter.
- Generate dashboard summaries and KPI explanations.
- Suggest possible root causes as hypotheses.
- Explain anomalies.
- Validate provider responses before accepting them.
- Handle provider timeouts and failures safely.
- Store relevant provider, model, and prompt-version metadata.
- Avoid sending credentials, unnecessary raw data, or private evidence.
- Never modify deterministic KPI calculations or alert states.

Existing AIInsight-related entities will be reused.

## 4. Platform Authorization Requirements

Authorization must follow:

**Role + Scope + Permission**

Existing entities and definitions include:

- PlatformRole
- PlatformRoleAssignment
- PlatformRoleAssignmentScope
- PermissionCode
- AdminCoveragePermission
- DataSourceAccessPermission

A separate platform role-permission mapping has not yet been identified. Its necessity must be investigated before proposing any schema change.

Platform roles must remain separate from customer roles.

## 5. Audit Requirements

The existing AuditEvent model will be reviewed for recording:

- AI insight generation outcomes.
- Unauthorized AI requests.
- Operational incident actions.
- Platform operator actions.
- Security-sensitive changes.
- Relevant failures and administrative activities.

Sensitive information and credentials must never be stored in audit metadata.

## 6. Operational Incident Requirements

Existing entities:

- OperationalIncident
- IncidentUpdate
- PlatformOperator

The implementation must support authorized incident viewing, acknowledgement, resolution, and audit recording.

Actions must be restricted according to platform roles and scopes.

## 7. Health and Readiness Monitoring

The API should expose:

- Liveness status.
- Database readiness.
- Worker readiness.
- Scheduler readiness.
- Operational dependency status.

Health checks are operational API functionality and do not automatically require new database tables.

Worker and scheduler ownership must be coordinated with the Team Lead.

## 8. Outstanding Design Questions

1. Is an explicit platform role-permission mapping required?
2. Which existing AIInsight relationships are required for each AI use case?
3. Which AI generation outcomes and failures must be persisted?
4. How should API, database, worker, and scheduler health be aggregated?
5. Which Member 05 incident actions require additional audit events?
6. Who owns shared worker and scheduler infrastructure?

## 9. Implementation and Testing Plan

1. Review existing Prisma entities and relationships.
2. Confirm outstanding design decisions with the Team Lead.
3. Obtain approval for any shared schema modifications.
4. Implement the approved AI provider integration.
5. Integrate backend authorization.
6. Implement operational health and incident functionality.
7. Test unauthorized requests, timeouts, malformed responses, provider failures, and incident authorization.
8. Generate and replay migrations only after database approval, using a disposable test database first.

## 10. Current Status

This document is an initial design draft. It does not represent approval of new database entities, migration generation, migration application, or production readiness.
