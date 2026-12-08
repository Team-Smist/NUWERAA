# NUWERAA v1.5 Canonical Master ERD — Relationship Register

Source: the user-approved ten-page NUWERAA v1.5 Canonical Master ERD. This register records the 156 distinct parent-child relationship pairs used for Prisma source reconciliation.

| Parent / source | Child / target | Cardinality | Relationship rule |
|---|---|---:|---|
| Tenant | Organization | 1:1 | one-to-one binding; Organization.tenantId UNIQUE |
| Tenant | TenantProvisioningAttempt | 1:0..N | provisioning attempts/history |
| Plan | PlanVersion | 1:1..N | versioned plan terms |
| Tenant | Subscription | 1:0..N | subscription history; one eligible current |
| PlanVersion | Subscription | 1:0..N | selected plan version |
| Subscription | SubscriptionChange | 1:0..N | scheduled next-period change |
| PlanVersion | SubscriptionChange | 1:0..N | from/to plan version references |
| Subscription | PaymentConsent | 1:0..N | explicit recurring-charge consent history |
| Subscription | PaymentMethodReference | 1:0..N | provider references only |
| Subscription | PaymentAttempt | 1:0..N | charge attempts |
| PaymentMethodReference | PaymentAttempt | 1:0..N | payment method used |
| Subscription | PaymentGracePeriod | 1:0..N | 7-day access grace periods |
| PaymentAttempt | PaymentGracePeriod | 1:0..1 | failed attempt initiating grace |
| Subscription | PaymentProviderEvent | 1:0..N | verified provider event stream |
| PaymentAttempt | PaymentProviderEvent | 1:0..N | event reconciliation |
| Tenant | TenantDeletionRequest | 1:0..N | request/approval workflow only |
| TenantDeletionRequest | TenantDeletionRetentionCheck | 1:0..N | retention/hold checks |
| Organization | OrganizationUnit | 1:0..N | dynamic hierarchy roots |
| OrganizationUnit | OrganizationUnit | 1:0..N | parent -> child; self-reference |
| OrganizationUnit | Team | 1:0..N | unit contains teams |
| Organization | Team | 1:0..N | tenant-owned teams |
| Organization | User | 1:0..N | customer users |
| User | RoleAssignment | 1:0..N | role history; only one active role at a time per user/org |
| RoleAssignment | RoleAssignmentScope | 1:0..N | Admin OrganizationUnit scopes |
| OrganizationUnit | RoleAssignmentScope | 1:0..N | scope target |
| Organization | CustomerInvitation | 1:0..N | customer invitations |
| User | CustomerInvitation | 1:0..N | inviter; accepted user FK also optional |
| CustomerInvitation | CustomerInvitationScope | 1:0..N | pending Admin scopes |
| Team | CustomerInvitation | 1:0..N | optional initial Team for invited Team Leader / Member |
| OrganizationUnit | CustomerInvitationScope | 1:0..N | invitation scope targets |
| User | CustomerMFAFactor | 1:0..N | encrypted TOTP factors |
| User | CustomerMFARecoveryCode | 1:0..N | one-time code hashes |
| User | CustomerAuthSession | 1:0..N | MFA-verified sessions only |
| User | TeamLeaderAssignment | 1:0..N | Team Leader assignment history |
| Team | TeamLeaderAssignment | 1:0..N | Team leader history |
| Team | TeamMembership | 1:0..N | membership history |
| User | TeamMembership | 1:0..N | Member membership history |
| User | TransferRequest | 1:0..N | member/requester/decision actor roles |
| Team | TransferRequest | 1:0..N | source/destination team roles |
| RoleAssignment | AdminCoverageAssignment | 1:0..N | absent/covering Admin role assignment roles |
| AdminCoverageAssignment | AdminCoverageScope | 1:1..N | covered OrganizationUnit scopes |
| OrganizationUnit | AdminCoverageScope | 1:0..N | covered unit |
| AdminCoverageAssignment | AdminCoveragePermission | 1:1..N | delegated permission verbs |
| PlatformOperator | PlatformRoleAssignment | 1:0..N | platform role history |
| PlatformRoleAssignment | PlatformRoleAssignmentScope | 1:0..N | platform/tenant scopes |
| Tenant | PlatformRoleAssignmentScope | 1:0..N | tenant-specific scope when scopeType=TENANT |
| PlatformOperator | PlatformInvitation | 1:0..N | inviter / activated operator |
| PlatformOperator | PlatformMFAFactor | 1:0..N | encrypted TOTP factors |
| PlatformOperator | PlatformMFARecoveryCode | 1:0..N | one-time recovery code hashes |
| PlatformOperator | PlatformAuthSession | 1:0..N | MFA-verified sessions only |
| Tenant | SupportTicket | 1:0..N | tenant support tickets |
| SupportTicket | SupportTicketMessage | 1:0..N | ticket conversation |
| SupportTicket | RecoveryCase | 1:0..1 | optional recovery workflow linked to ticket |
| RecoveryCase | RecoveryAction | 1:0..N | single-use 30-minute actions |
| OperationalIncident | IncidentUpdate | 1:0..N | operator incident history |
| Organization | DataSource | 1:0..N | organization-owned sources |
| DataSource | DataSourceAccessGrant | 1:0..N | separate scope access |
| DataSourceAccessGrant | DataSourceAccessPermission | 1:1..N | explicit allowed verbs |
| DataSource | DataSourceActivationRequest | 1:0..N | Admin request; Super Admin review |
| User | DataSourceActivationRequest | 1:0..N | requester/reviewer roles |
| DataSource | IngestionRun | 1:0..N | manual / daily scheduled runs |
| DataSource | DataQualityRule | 1:0..N | configured rules; required by activation gate |
| DataSource | SourceValidationRun | 1:0..N | connection/quality validation run |
| IngestionRun | SourceValidationRun | 1:0..N | validation for ingestion run |
| SourceValidationRun | SourceValidationResult | 1:0..N | per-rule results |
| DataQualityRule | SourceValidationResult | 1:0..N | rule evaluated |
| DataSource | PhysicalField | 1:0..N | discovered physical schema fields |
| PhysicalField | FieldMapping | 1:0..N | physical -> semantic mapping |
| SemanticVariable | FieldMapping | 1:0..N | semantic variable target |
| Organization | SemanticVariable | 1:0..N | organization-owned semantics |
| Organization | KPIDefinition | 1:0..N | organization-owned KPI definitions |
| KPIDefinition | KPIDefinitionVersion | 1:1..N | versioned formula |
| KPIDefinitionVersion | KPIFormulaVariable | 1:1..N | required semantic inputs |
| SemanticVariable | KPIFormulaVariable | 1:0..N | formula references semantic variable only |
| KPIDefinition | KPIAssignment | 1:0..N | definition assigned at target scope |
| Organization | KPIAssignment | 1:0..N | owning organization |
| KPIAssignment | KPITarget | 1:1..N | explicit effective-dated targets |
| KPIAssignment | KPIObservation | 1:0..N | calculated period results |
| KPIAssignment | KPIStatus | 1:0..N | canonical status per period |
| KPIObservation | KPIStatus | 1:0..1 | status may exist without observation for NO_DATA |
| KPITarget | KPIStatus | 1:0..N | target configuration used by status |
| KPITarget | KPIObservation | 1:0..N | configuration used for calculation |
| KPIDefinitionVersion | KPIObservation | 1:0..N | formula version used |
| KPIObservation | KPIBreach | 1:0..N | detected breach events |
| KPIObservation | AnomalyDetectionResult | 1:0..N | rolling median + MAD; advisory only |
| KPITarget | KPIBreach | 1:0..N | threshold configuration used |
| KPIAssignment | Alert | 1:0..N | alerts for assignment |
| KPIObservation | Alert | 1:0..N | optional observation context |
| KPIBreach | Alert | 1:0..1 | one breach may create at most one Alert |
| Alert | AlertEscalation | 1:0..N | escalation history |
| Alert | RootCauseRecord | 1:0..1 | one current root-cause record |
| Alert | FollowUpRecord | 1:0..1 | one current follow-up record |
| Organization | RootCauseCategory | 1:0..N | organization-scoped category |
| RootCauseCategory | RootCauseRecord | 1:0..N | category reference |
| Team | TeamActivity | 1:0..N | team activity |
| Alert | Comment | 1:0..N | typed resource FK |
| KPIObservation | Comment | 1:0..N | typed resource FK |
| TeamActivity | Comment | 1:0..N | typed resource FK |
| Alert | Evidence | 1:0..N | typed resource FK |
| KPIObservation | Evidence | 1:0..N | typed resource FK |
| TeamActivity | Evidence | 1:0..N | typed resource FK |
| Evidence | EvidenceVersion | 1:1..N | versioned replacement / scan status |
| User | Notification | 1:0..N | customer recipient when target FK is populated |
| PlatformOperator | Notification | 1:0..N | platform recipient when target FK is populated |
| Notification | NotificationDeliveryAttempt | 1:0..N | in-app/email delivery and retries |
| AIInsight | AIInsightObservation | 1:0..N | observation context links |
| KPIObservation | AIInsightObservation | 1:0..N | observation linked to insight |
| AIInsight | AIInsightAlert | 1:0..N | alert context links |
| AIInsight | AIInsightAnomaly | 1:0..N | anomaly explanation links |
| AnomalyDetectionResult | AIInsightAnomaly | 1:0..N | anomaly result explained by AI |
| Alert | AIInsightAlert | 1:0..N | alert linked to insight |
| Organization | OrganizationStructureDraft | 1:0..N | AI hierarchy draft |
| Organization | AIInsight | 1:0..N | organization-scoped AI insight history |
| Organization | ExportJob | 1:0..N | scope-filtered report/export jobs |
| Tenant | AuditEvent | 1:0..N | optional tenant reference |
| Organization | AuditEvent | 1:0..N | optional organization reference |
| User | AuditEvent | 1:0..N | actor when actorDomain=CUSTOMER |
| PlatformOperator | AuditEvent | 1:0..N | actor when actorDomain=PLATFORM |
| PlatformOperator | SubscriptionChange | 1:0..N | requestedByOperatorId |
| PlatformOperator | TenantDeletionRequest | 1:0..N | requester / approver roles |
| PlatformOperator | TenantDeletionRetentionCheck | 1:0..N | retention check operator |
| Organization | AdminCoverageAssignment | 1:0..N | organization boundary |
| User | AdminCoverageAssignment | 1:0..N | createdByUserId |
| User | SupportTicket | 1:0..N | customer ticket creator |
| PlatformOperator | SupportTicket | 1:0..N | assigned support agent |
| User | SupportTicketMessage | 1:0..N | customer message author |
| PlatformOperator | SupportTicketMessage | 1:0..N | operator message author |
| User | RecoveryCase | 1:0..N | customer recovery target / customer SA approver |
| PlatformOperator | RecoveryCase | 1:0..N | platform recovery target / verifier / approver |
| PlatformOperator | OperationalIncident | 1:0..N | incident acknowledgement / resolution actor |
| PlatformOperator | IncidentUpdate | 1:0..N | incident update author |
| User | DataSource | 1:0..N | creator / activation actor |
| OrganizationUnit | DataSourceAccessGrant | 1:0..N | OrganizationUnit scope target |
| Team | DataSourceAccessGrant | 1:0..N | Team scope target |
| RoleAssignment | DataSourceAccessGrant | 1:0..N | authorized grantor role |
| SourceValidationRun | DataSourceActivationRequest | 1:0..N | validated run referenced by request |
| User | IngestionRun | 1:0..N | manual ingestion actor |
| User | DataQualityRule | 1:0..N | rule creator |
| User | FieldMapping | 1:0..N | mapping creator |
| User | KPIDefinition | 1:0..N | definition creator |
| OrganizationUnit | KPIAssignment | 1:0..N | organizational-unit assignment target |
| Team | KPIAssignment | 1:0..N | Team assignment target |
| User | KPIAssignment | 1:0..N | Member / Team Leader target and assignment creator |
| User | Alert | 1:0..N | acknowledgement / resolution actor |
| User | AlertEscalation | 1:0..N | escalation recipient |
| AdminCoverageAssignment | AlertEscalation | 1:0..N | temporary Admin coverage routing |
| User | RootCauseCategory | 1:0..N | category creator |
| User | RootCauseRecord | 1:0..N | root-cause author / editor |
| User | FollowUpRecord | 1:0..N | follow-up editor |
| Organization | TeamActivity | 1:0..N | activity tenant boundary |
| User | TeamActivity | 1:0..N | activity owner / creator |
| User | Comment | 1:0..N | comment / member-context author |
| User | Evidence | 1:0..N | evidence uploader |
| User | AIInsight | 1:0..N | AI insight requester |
| User | OrganizationStructureDraft | 1:0..N | draft creator / confirmer |
| User | ExportJob | 1:0..N | export requester |

The source register reports 156 unique parent-child relationship pairs. Verify counts and content against the pinned GitHub source before making a schema change.
