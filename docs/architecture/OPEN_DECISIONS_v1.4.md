# NUWERAA v1.4 – Open Decision Register

**Source:** `NUWERAA_05_Control_Layer_Requirements_Baseline_v1.4.md` §15.  
**Rule:** All entries below remain OPEN. Do not fill values from general practice or implementation convenience. Closure requires an explicit, versioned project decision or verified external evidence, with affected documents and tests updated.

| ID | Open decision | Affected areas |
|---|---|---|
| CL-OPEN-01 | Exact field/category list for suspended dashboard/data visibility and sensitive-data masking. | Tenant gate, serializers, dashboards, exports, tests |
| CL-OPEN-02 | Complete platform Role + Scope + Permission matrix. | Platform guards, APIs, UI, tests |
| CL-OPEN-03 | Deletion retention schedule by data category, holds, backup expiry and deletion verification. | Deletion orchestration, storage, audit, operations |
| CL-OPEN-04 | Whether a separate independent approver is required in addition to Platform Super Admin approval. | Deletion workflow and authorization |
| CL-OPEN-05 | Recovery identity evidence, verification method, approval conditions and expiry duration. | Support recovery and identity services |
| CL-OPEN-06 | PayHere merchant-account eligibility for USD recurring charges and live trial-end workflow. | Billing integration and production eligibility |
| CL-OPEN-07 | Exact payment retry cadence, failed-trial-payment states, notifications, refunds, chargebacks and plan-change behavior. | Billing, webhook state machine, notifications |
| CL-OPEN-08 | Tenant lifecycle transition matrix for manual suspension, deactivation, cancellation, subscription expiry, successful payment and reactivation. | Tenant lifecycle and gating |
| CL-OPEN-09 | Exact plan prices, usage/feature limits and tax/proration policy. | Plans, subscriptions, commercial UI |
| CL-OPEN-10 | Production email provider, hosting/secrets configuration, monitoring targets and deployment runbook. | Environment, notifications, operations |
| CL-OPEN-11 | Formal supervisor/team review and approval of the consolidated v1.4 pack. | Requirements governance and release status |
| CL-OPEN-12 | UML compilation/rendering and visual inspection; runtime security/payment tests remain implementation gates. | UML, CI, QA and release acceptance |

## Additional integration questions surfaced by the clean rebuild audit

These do not replace the 12 source open decisions; they are engineering gaps to resolve and record before the physical schema and cross-layer APIs are frozen:

- Tenant-to-Organization mapping cardinality and ownership lifecycle.
- Platform audit-event schema and relationship to customer audit events.
- Control Layer domain entities and exact API contracts integrated into carried-forward role-specific models.
- One canonical Prisma schema/migration ownership strategy across all five feature areas.
- Exact fields/endpoints available in SUSPENDED state after CL-OPEN-01 is resolved.

Record every resolution with date, source, rationale, affected requirements, schema/API/UML impact, migration impact and test impact.
