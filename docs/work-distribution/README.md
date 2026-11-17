# Work Distribution

The audited v1.4 allocation assigns these bounded full-stack feature areas:

| Member | Feature ownership |
|---|---|
| 01 | Identity, Access, Organization & Tenant Lifecycle |
| 02 | Data Sources, Semantic Mapping, Data Quality & Support |
| 03 | KPI Engine, Dashboards & Subscription/Billing |
| 04 | Alerts, Root Cause, Follow-up, Reports & Audit |
| 05 | Shared AI Adapter, Control Console & Operations |

Every member owns frontend, backend/API, domain database changes, integration, tests, documentation and demonstration evidence for their bounded feature area. Shared contracts have named accountability; shared responsibility must not mean unowned responsibility.

Important hand-offs:
- Member 1 owns identity/session recovery enforcement; Member 2 owns support/recovery case workflow; Member 4 owns audit visibility.
- Member 1 owns tenant lifecycle/access gate; Member 3 supplies subscription eligibility/payment facts; Member 4 enforces export/report restrictions; Member 5 exposes operational health.
- Member 3 owns deterministic KPI truth; Member 2 owns source quality/mapping inputs; Member 4 owns breach-to-alert workflow; AI cannot alter KPI truth.
- Every feature owner emits audit events; Member 4 owns shared audit query/view and event completeness tests.
- Member 5 owns the shared AI adapter; Members 1–4 own feature-specific AI use cases and tests.

The detailed audited allocation is preserved in the uploaded v1.4 work-distribution artifact. This allocation is an implementation-planning proposal and does not claim supervisor approval or completed implementation.
