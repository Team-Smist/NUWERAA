import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AuditEventWriteInput,
  canTransitionTenantLifecycle,
  InvitationCreatedResponseDto,
  isPermanentTenantDeletionExecutionEnabled,
  OrganizationContextDto,
  OrganizationUnitNodeDto,
  PERMANENT_TENANT_DELETION_EXECUTION_STATE,
  redactSensitiveString,
  resolveDescendantOrganizationUnitIds,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
  TeamScopeDto,
  TENANT_LIFECYCLE_STATES,
  TENANT_SUSPENSION_REASONS,
  TenantLifecycleState,
  TenantSummaryDto,
  TenantSuspensionReason,
  validateAuditEventEnvelope,
} from "@nuweraa/shared";
import { randomUUID } from "node:crypto";
import {
  CustomerAuthService,
  resolveCorrelationUuid,
  resolveResourceUuid,
} from "../auth";
import { PrismaService } from "../prisma/prisma.service";

export interface CreateAndProvisionTenantDto {
  readonly tenantCode: string;
  readonly contactEmail: string;
  readonly organizationName: string;
  readonly timezone?: string;
  readonly industry?: string;
  readonly initialSuperAdminEmail?: string;
  readonly correlationId?: string;
}

export type InvitationDeliveryStatus =
  | "NOT_REQUESTED"
  | "DISPATCHED_DEV_OUTBOX"
  | "DELIVERY_UNAVAILABLE_PENDING_OUTBOX_ADAPTER";

export interface ProvisionedTenantResult {
  readonly tenant: TenantSummaryDto;
  readonly organization: OrganizationContextDto;
  readonly provisioningAttempt: {
    readonly id: string;
    readonly attemptNo: number;
    readonly state: string;
    readonly startedAt: string;
    readonly completedAt: string | null;
  } | null;
  readonly initialSuperAdminInvitation?: InvitationCreatedResponseDto;
  readonly invitationDeliveryStatus: InvitationDeliveryStatus;
}

export interface TransitionTenantLifecycleDto {
  readonly targetState: TenantLifecycleState;
  readonly suspensionReason?: TenantSuspensionReason;
  readonly reason: string;
  readonly correlationId?: string;
}

export interface RequestTenantDeletionDto {
  readonly reason: string;
  readonly correlationId?: string;
}

export interface TenantDeletionRequestDto {
  readonly id: string;
  readonly tenantId: string;
  readonly requestedByOperatorId: string;
  readonly status: string;
  readonly executionGate: string;
  readonly reason: string;
  readonly requestedAt: string;
}

export interface CreateOrganizationUnitDto {
  readonly name: string;
  readonly parentUnitId?: string | null;
  readonly unitType?: string;
  readonly correlationId?: string;
}

export interface CreateTeamDto {
  readonly name: string;
  readonly organizationUnitId: string;
  readonly correlationId?: string;
}

export interface CustomerOrganizationContextResponse {
  readonly organization: OrganizationContextDto;
  readonly organizationUnits: readonly OrganizationUnitNodeDto[];
  readonly teams: readonly TeamScopeDto[];
}

interface TenantRecordLike {
  readonly id: string;
  readonly tenantCode: string;
  readonly contactEmail: string;
  readonly lifecycleState: TenantLifecycleState;
  readonly suspensionReason: string | null;
  readonly createdAt: Date;
  readonly activatedAt: Date | null;
  readonly deactivatedAt: Date | null;
  readonly organizationByTenantId?: OrganizationRecordLike | null;
}

interface OrganizationRecordLike {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly industry: string | null;
  readonly timezone: string;
  readonly status: string;
  readonly createdAt: Date;
}

interface OrganizationUnitRecordLike {
  readonly id: string;
  readonly organizationId: string;
  readonly parentUnitId: string | null;
  readonly name: string;
  readonly unitType: string;
  readonly status: string;
  readonly createdAt: Date;
}

interface TeamRecordLike {
  readonly id: string;
  readonly organizationId: string;
  readonly organizationUnitId: string;
  readonly name: string;
  readonly status: string;
  readonly createdAt: Date;
  readonly teamLeaderAssignmentByTeamId?: ReadonlyArray<{
    readonly teamLeaderUserId: string;
    readonly status: string;
    readonly startAt?: Date;
    readonly endAt?: Date | null;
  }>;
}

@Injectable()
export class TenancyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customerAuth: CustomerAuthService,
  ) {}

  /* -------------------------------------------------------------------------- */
  /* Platform Tenant Lifecycle & Onboarding (D-032, D-042, D-035, DEMO_04)     */
  /* -------------------------------------------------------------------------- */

  public async createAndProvisionTenant(
    actor: ResolvedPlatformActorContext,
    dto: CreateAndProvisionTenantDto,
  ): Promise<ProvisionedTenantResult> {
    this.assertPlatformSuperAdmin(actor);

    const tenantCode = this.requireNonEmptyString(dto?.tenantCode, "tenantCode", 40).toUpperCase();
    const contactEmail = this.requireValidEmail(dto?.contactEmail, "contactEmail");
    const organizationName = this.requireNonEmptyString(dto?.organizationName, "organizationName", 200);
    const initialSuperAdminEmail =
      dto?.initialSuperAdminEmail !== undefined && dto?.initialSuperAdminEmail !== null
        ? this.requireValidEmail(
            dto.initialSuperAdminEmail,
            "initialSuperAdminEmail",
          )
        : null;
    const timezone =
      typeof dto?.timezone === "string" && dto.timezone.trim().length > 0
        ? dto.timezone.trim().slice(0, 64)
        : "UTC";
    const industry =
      typeof dto?.industry === "string" && dto.industry.trim().length > 0
        ? dto.industry.trim().slice(0, 100)
        : null;
    const correlationId = resolveCorrelationUuid(dto?.correlationId);
    const now = new Date();

    const loadExistingByCode = () =>
      this.prisma.tenant.findUnique({
        where: { tenantCode },
        include: {
          organizationByTenantId: true,
          tenantProvisioningAttemptByTenantId: {
            orderBy: { attemptNo: "asc" },
          },
        },
      }) as Promise<
        | (TenantRecordLike & {
            readonly tenantProvisioningAttemptByTenantId?: ReadonlyArray<{
              readonly id: string;
              readonly attemptNo: number;
              readonly state: string;
              readonly startedAt: Date;
              readonly completedAt: Date | null;
            }>;
          })
        | null
      >;

    const handleExistingReplay = async (
      existing: NonNullable<Awaited<ReturnType<typeof loadExistingByCode>>>,
    ): Promise<ProvisionedTenantResult> => {
      if (
        existing.lifecycleState === "ACTIVE" &&
        existing.organizationByTenantId &&
        existing.contactEmail.toLowerCase() === contactEmail
      ) {
        const completedAttempt =
          existing.tenantProvisioningAttemptByTenantId?.find(
            (a) => a.state === "COMPLETED",
          ) ??
          existing.tenantProvisioningAttemptByTenantId?.[0] ??
          null;

        const inviteResume = await this.ensureInitialSuperAdminInvitation({
          actor,
          organizationId: existing.organizationByTenantId.id,
          tenantId: existing.id,
          initialSuperAdminEmail,
          correlationId,
          now,
        });

        const latestUpdatedAt = await this.resolveLatestLifecycleUpdatedAt(
          existing,
        );

        return {
          tenant: this.toTenantSummaryDto(
            existing,
            existing.organizationByTenantId,
            latestUpdatedAt,
          ),
          organization: this.toOrganizationContextDto(
            existing.organizationByTenantId,
            existing,
          ),
          provisioningAttempt: completedAttempt
            ? {
                id: completedAttempt.id,
                attemptNo: completedAttempt.attemptNo,
                state: completedAttempt.state,
                startedAt: completedAttempt.startedAt.toISOString(),
                completedAt: completedAttempt.completedAt
                  ? completedAttempt.completedAt.toISOString()
                  : null,
              }
            : null,
          ...(inviteResume.invitation
            ? { initialSuperAdminInvitation: inviteResume.invitation }
            : {}),
          invitationDeliveryStatus: inviteResume.deliveryStatus,
        };
      }

      throw new ConflictException(
        `Tenant with code "${tenantCode}" already exists.`,
      );
    };

    const existing = await loadExistingByCode();
    if (existing) {
      return handleExistingReplay(existing);
    }

    const tenantId = randomUUID();
    const organizationId = randomUUID();
    const attemptId = randomUUID();

    let provisioned: {
      readonly tenant: TenantRecordLike;
      readonly organization: OrganizationRecordLike;
      readonly attempt: {
        readonly id: string;
        readonly attemptNo: number;
        readonly state: string;
        readonly startedAt: Date;
        readonly completedAt: Date | null;
      };
    };

    try {
      provisioned = await this.prisma.$transaction(async (tx: any) => {
        await tx.tenant.create({
          data: {
            id: tenantId,
            tenantCode,
            contactEmail,
            lifecycleState: "PENDING",
            suspensionReason: null,
            createdAt: now,
            activatedAt: null,
            deactivatedAt: null,
          },
        });

        const attempt = await tx.tenantProvisioningAttempt.create({
          data: {
            id: attemptId,
            tenantId,
            attemptNo: 1,
            state: "STARTED",
            startedAt: now,
            completedAt: null,
            errorCode: null,
            retryAt: null,
          },
        });

        await tx.tenant.update({
          where: { id: tenantId },
          data: { lifecycleState: "PROVISIONING" },
        });

        const organization = (await tx.organization.create({
          data: {
            id: organizationId,
            tenantId,
            name: organizationName,
            industry,
            timezone,
            status: "ACTIVE",
            createdAt: now,
          },
        })) as OrganizationRecordLike;

        const activeTenant = (await tx.tenant.update({
          where: { id: tenantId },
          data: {
            lifecycleState: "ACTIVE",
            activatedAt: now,
          },
        })) as TenantRecordLike;

        const completedAttempt = await tx.tenantProvisioningAttempt.update({
          where: { id: attempt.id },
          data: {
            state: "COMPLETED",
            completedAt: now,
          },
        });

        await this.recordAuditEvent(tx, {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: actor.actorId,
          tenantId,
          organizationId,
          action: "TENANT_CREATED",
          resourceType: "Tenant",
          resourceId: tenantId,
          outcome: "SUCCESS",
          correlationId,
          metadata: { tenantCode, organizationId },
        });

        await this.recordAuditEvent(tx, {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: actor.actorId,
          tenantId,
          organizationId,
          action: "TENANT_PROVISIONED",
          resourceType: "TenantProvisioningAttempt",
          resourceId: completedAttempt.id,
          outcome: "SUCCESS",
          correlationId,
          metadata: {
            tenantCode,
            organizationId,
            attemptNo: completedAttempt.attemptNo,
          },
        });

        return {
          tenant: activeTenant,
          organization,
          attempt: completedAttempt,
        };
      });
    } catch (error: unknown) {
      if (this.isUniqueConstraintViolation(error)) {
        const raced = await loadExistingByCode();
        if (raced) {
          return handleExistingReplay(raced);
        }
        throw new ConflictException(
          `Tenant with code "${tenantCode}" already exists.`,
        );
      }
      throw error;
    }

    const inviteDispatch = await this.ensureInitialSuperAdminInvitation({
      actor,
      organizationId: provisioned.organization.id,
      tenantId: provisioned.tenant.id,
      initialSuperAdminEmail,
      correlationId,
      now,
    });

    return {
      tenant: this.toTenantSummaryDto(
        provisioned.tenant,
        provisioned.organization,
        now,
      ),
      organization: this.toOrganizationContextDto(
        provisioned.organization,
        provisioned.tenant,
      ),
      provisioningAttempt: {
        id: provisioned.attempt.id,
        attemptNo: provisioned.attempt.attemptNo,
        state: provisioned.attempt.state,
        startedAt: provisioned.attempt.startedAt.toISOString(),
        completedAt: provisioned.attempt.completedAt
          ? provisioned.attempt.completedAt.toISOString()
          : null,
      },
      ...(inviteDispatch.invitation
        ? { initialSuperAdminInvitation: inviteDispatch.invitation }
        : {}),
      invitationDeliveryStatus: inviteDispatch.deliveryStatus,
    };
  }

  public async listTenants(
    actor: ResolvedPlatformActorContext,
  ): Promise<TenantSummaryDto[]> {
    this.assertPlatformReader(actor);

    if (actor.scopeType === "TENANT" && actor.tenantScopeIds.length === 0) {
      return [];
    }

    const where =
      actor.scopeType === "TENANT"
        ? { id: { in: [...actor.tenantScopeIds] } }
        : undefined;

    const tenants = (await this.prisma.tenant.findMany({
      where,
      include: { organizationByTenantId: true },
      orderBy: { createdAt: "desc" },
    })) as TenantRecordLike[];

    await this.recordAuditEvent(this.prisma, {
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: actor.actorId,
      tenantId: null,
      organizationId: null,
      action: "TENANT_LIST_VIEWED",
      resourceType: "Tenant",
      resourceId: null,
      outcome: "SUCCESS",
      metadata: {
        scopeType: actor.scopeType,
        count: tenants.length,
      },
    });

    const summaries = await Promise.all(
      tenants.map(async (t) =>
        this.toTenantSummaryDto(
          t,
          t.organizationByTenantId ?? null,
          await this.resolveLatestLifecycleUpdatedAt(t),
        ),
      ),
    );
    return summaries;
  }

  public async getTenantDetail(
    actor: ResolvedPlatformActorContext,
    tenantId: string,
  ): Promise<TenantSummaryDto> {
    this.assertPlatformReader(actor);
    const normalizedTenantId = this.requireNonEmptyString(tenantId, "tenantId");

    if (
      actor.scopeType === "TENANT" &&
      !actor.tenantScopeIds.includes(normalizedTenantId)
    ) {
      throw new ForbiddenException(
        "Platform operator is not scoped to access this tenant.",
      );
    }

    const tenant = (await this.prisma.tenant.findUnique({
      where: { id: normalizedTenantId },
      include: { organizationByTenantId: true },
    })) as TenantRecordLike | null;

    if (!tenant) {
      throw new NotFoundException(`Tenant "${normalizedTenantId}" not found.`);
    }

    const orgId = tenant.organizationByTenantId?.id ?? null;
    await this.recordAuditEvent(this.prisma, {
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: actor.actorId,
      tenantId: orgId ? tenant.id : null,
      organizationId: orgId,
      action: "TENANT_DETAIL_VIEWED",
      resourceType: "Tenant",
      resourceId: tenant.id,
      outcome: "SUCCESS",
      metadata: {
        scopeType: actor.scopeType,
        targetTenantId: tenant.id,
      },
    });

    const latestUpdatedAt = await this.resolveLatestLifecycleUpdatedAt(tenant);
    return this.toTenantSummaryDto(
      tenant,
      tenant.organizationByTenantId ?? null,
      latestUpdatedAt,
    );
  }

  public async transitionTenantLifecycle(
    actor: ResolvedPlatformActorContext,
    tenantId: string,
    dto: TransitionTenantLifecycleDto,
  ): Promise<TenantSummaryDto> {
    const normalizedTenantId = this.requireNonEmptyString(tenantId, "tenantId");
    this.assertPlatformSuperAdmin(actor, normalizedTenantId);
    const reason = this.requireNonEmptyString(dto?.reason, "reason");
    const correlationId = resolveCorrelationUuid(dto?.correlationId);

    if (
      !(TENANT_LIFECYCLE_STATES as readonly string[]).includes(
        dto?.targetState ?? "",
      )
    ) {
      throw new BadRequestException("Invalid targetState.");
    }

    if (dto.targetState === "SUSPENDED") {
      if (
        !dto.suspensionReason ||
        !(TENANT_SUSPENSION_REASONS as readonly string[]).includes(
          dto.suspensionReason,
        )
      ) {
        throw new BadRequestException(
          "Valid suspensionReason is required when transitioning a tenant to SUSPENDED.",
        );
      }
    }

    const existing = (await this.prisma.tenant.findUnique({
      where: { id: normalizedTenantId },
      include: { organizationByTenantId: true },
    })) as TenantRecordLike | null;

    if (!existing) {
      throw new NotFoundException(`Tenant "${normalizedTenantId}" not found.`);
    }

    const effectiveSuspensionReason =
      dto.targetState === "SUSPENDED"
        ? dto.suspensionReason
        : ((existing.suspensionReason as TenantSuspensionReason | null) ??
          undefined);

    const isPaymentSuspension =
      effectiveSuspensionReason === "PAYMENT_FAILURE" ||
      effectiveSuspensionReason === "SUBSCRIPTION_CANCELLED_PERIOD_END";

    // Finding #6: Payment-related restoration requires server-side verified payment &
    // eligible subscription evidence rather than caller flags or role bypass.
    const serverPaymentVerifiedAndEligible =
      existing.lifecycleState === "SUSPENDED" &&
      dto.targetState === "ACTIVE" &&
      isPaymentSuspension
        ? await this.hasServerVerifiedPaymentAndEligibility(
            normalizedTenantId,
            effectiveSuspensionReason,
          )
        : false;

    const allowed = canTransitionTenantLifecycle(
      existing.lifecycleState,
      dto.targetState,
      {
        suspensionReason: effectiveSuspensionReason,
        paymentVerifiedAndEligible: serverPaymentVerifiedAndEligible,
        restoredByPlatformSuperAdmin:
          actor.role === "PLATFORM_SUPER_ADMIN" && !isPaymentSuspension,
      },
    );

    if (!allowed) {
      throw new ConflictException(
        `Tenant lifecycle transition from ${existing.lifecycleState} to ${dto.targetState} is not permitted.`,
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx: any) => {
      const nextSuspensionReason =
        dto.targetState === "SUSPENDED"
          ? dto.suspensionReason!
          : dto.targetState === "ACTIVE"
            ? null
            : existing.suspensionReason;

      // Finding #7: Conditional write on expected lifecycleState & suspensionReason
      // prevents concurrent overwrite of terminal DEACTIVATED or stale transitions.
      const conditionalUpdate = await tx.tenant.updateMany({
        where: {
          id: normalizedTenantId,
          lifecycleState: existing.lifecycleState,
          suspensionReason: existing.suspensionReason,
        },
        data: {
          lifecycleState: dto.targetState,
          suspensionReason: nextSuspensionReason,
          ...(dto.targetState === "ACTIVE" && !existing.activatedAt
            ? { activatedAt: now }
            : {}),
          ...(dto.targetState === "DEACTIVATED" ? { deactivatedAt: now } : {}),
        },
      });

      if (!conditionalUpdate || conditionalUpdate.count !== 1) {
        throw new ConflictException(
          `Tenant lifecycle state changed concurrently; reload and retry transition for "${normalizedTenantId}".`,
        );
      }

      const tenantRow = (await tx.tenant.findUnique({
        where: { id: normalizedTenantId },
        include: { organizationByTenantId: true },
      })) as TenantRecordLike | null;

      if (!tenantRow) {
        throw new NotFoundException(`Tenant "${normalizedTenantId}" not found.`);
      }

      const orgId = tenantRow.organizationByTenantId?.id ?? null;
      await this.recordAuditEvent(tx, {
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: actor.actorId,
        tenantId: orgId ? tenantRow.id : null,
        organizationId: orgId,
        action: `TENANT_LIFECYCLE_${dto.targetState}`,
        resourceType: "Tenant",
        resourceId: tenantRow.id,
        outcome: "SUCCESS",
        reason,
        correlationId,
        metadata: {
          targetTenantId: tenantRow.id,
          previousState: existing.lifecycleState,
          targetState: dto.targetState,
          suspensionReason: nextSuspensionReason,
          ...(serverPaymentVerifiedAndEligible
            ? { paymentVerifiedAndEligible: true }
            : {}),
          ...(dto.targetState === "SUSPENDED"
            ? { suspendedAt: now.toISOString() }
            : {}),
        },
      });

      return tenantRow;
    });

    return this.toTenantSummaryDto(
      updated,
      updated.organizationByTenantId ?? null,
      now,
    );
  }

  public async requestTenantDeletion(
    actor: ResolvedPlatformActorContext,
    tenantId: string,
    dto: RequestTenantDeletionDto,
  ): Promise<TenantDeletionRequestDto> {
    const normalizedTenantId = this.requireNonEmptyString(tenantId, "tenantId");
    this.assertPlatformSuperAdmin(actor, normalizedTenantId);
    const reason = this.requireNonEmptyString(dto?.reason, "reason");
    const correlationId = resolveCorrelationUuid(dto?.correlationId);

    const tenant = (await this.prisma.tenant.findUnique({
      where: { id: normalizedTenantId },
      include: { organizationByTenantId: true },
    })) as TenantRecordLike | null;

    if (!tenant) {
      throw new NotFoundException(`Tenant "${normalizedTenantId}" not found.`);
    }

    const now = new Date();
    const requestRow = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.tenantDeletionRequest.create({
        data: {
          id: randomUUID(),
          tenantId: tenant.id,
          requestedByOperatorId: actor.actorId,
          approvedByOperatorId: null,
          reason,
          status: "REQUESTED",
          requestedAt: now,
          approvedAt: null,
          executionGate: PERMANENT_TENANT_DELETION_EXECUTION_STATE,
        },
      });

      const orgId = tenant.organizationByTenantId?.id ?? null;
      await this.recordAuditEvent(tx, {
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: actor.actorId,
        tenantId: orgId ? tenant.id : null,
        organizationId: orgId,
        action: "TENANT_DELETION_REQUESTED",
        resourceType: "TenantDeletionRequest",
        resourceId: created.id,
        outcome: "SUCCESS",
        reason,
        correlationId,
        metadata: {
          targetTenantId: tenant.id,
          executionGate: PERMANENT_TENANT_DELETION_EXECUTION_STATE,
        },
      });

      return created;
    });

    return {
      id: requestRow.id,
      tenantId: requestRow.tenantId,
      requestedByOperatorId: requestRow.requestedByOperatorId,
      status: requestRow.status,
      executionGate: requestRow.executionGate,
      reason: requestRow.reason,
      requestedAt: requestRow.requestedAt.toISOString(),
    };
  }

  public async executePermanentTenantDeletion(
    actor: ResolvedPlatformActorContext,
    tenantId: string,
    deletionRequestId?: string,
    correlationId?: string,
  ): Promise<never> {
    const normalizedTenantId = this.requireNonEmptyString(tenantId, "tenantId");
    this.assertPlatformSuperAdmin(actor, normalizedTenantId);
    const traceId = resolveCorrelationUuid(correlationId);

    if (!isPermanentTenantDeletionExecutionEnabled()) {
      await this.recordAuditEvent(this.prisma, {
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: actor.actorId,
        tenantId: null,
        organizationId: null,
        action: "TENANT_PERMANENT_DELETION_EXECUTION_BLOCKED",
        resourceType: "TenantDeletionRequest",
        resourceId: resolveResourceUuid(deletionRequestId ?? tenantId),
        outcome: "DENIED",
        reason: PERMANENT_TENANT_DELETION_EXECUTION_STATE,
        correlationId: traceId,
        metadata: {
          tenantId,
          executionGate: PERMANENT_TENANT_DELETION_EXECUTION_STATE,
        },
      });

      throw new ForbiddenException(
        `Permanent tenant deletion execution is disabled (${PERMANENT_TENANT_DELETION_EXECUTION_STATE}).`,
      );
    }

    throw new ConflictException(
      `Permanent tenant deletion execution is blocked (${PERMANENT_TENANT_DELETION_EXECUTION_STATE}).`,
    );
  }

  /* -------------------------------------------------------------------------- */
  /* Customer Organization, OrganizationUnit & Team Services (D-03, D-043)      */
  /* -------------------------------------------------------------------------- */

  public async getOrganizationContext(
    actor: ResolvedCustomerActorContext,
  ): Promise<CustomerOrganizationContextResponse> {
    const organization = (await this.prisma.organization.findFirst({
      where: {
        id: actor.organizationId,
        tenantId: actor.tenantId,
      },
      include: { tenantByTenantId: true },
    })) as
      | (OrganizationRecordLike & { readonly tenantByTenantId?: TenantRecordLike | null })
      | null;

    if (!organization || !organization.tenantByTenantId) {
      throw new NotFoundException("Customer organization context not found.");
    }

    const { organizationUnits, teams } =
      await this.loadScopedOrganizationHierarchy(actor);

    return {
      organization: this.toOrganizationContextDto(
        organization,
        organization.tenantByTenantId,
      ),
      organizationUnits,
      teams,
    };
  }

  public async listOrganizationUnits(
    actor: ResolvedCustomerActorContext,
  ): Promise<OrganizationUnitNodeDto[]> {
    const { organizationUnits } =
      await this.loadScopedOrganizationHierarchy(actor);
    return organizationUnits;
  }

  public async listTeams(
    actor: ResolvedCustomerActorContext,
  ): Promise<TeamScopeDto[]> {
    const { teams } = await this.loadScopedOrganizationHierarchy(actor);
    return teams;
  }

  public async createOrganizationUnit(
    actor: ResolvedCustomerActorContext,
    dto: CreateOrganizationUnitDto,
  ): Promise<OrganizationUnitNodeDto> {
    if (actor.role !== "SUPER_ADMIN") {
      throw new ForbiddenException(
        "Only SUPER_ADMIN may create OrganizationUnits.",
      );
    }

    this.assertNoCallerTenancySpoof(dto);
    const name = this.requireNonEmptyString(dto?.name, "name", 200);
    const unitType =
      typeof dto?.unitType === "string" && dto.unitType.trim().length > 0
        ? dto.unitType.trim().slice(0, 80)
        : "UNIT";
    let parentUnitId: string | null = null;
    if (dto?.parentUnitId !== undefined && dto?.parentUnitId !== null) {
      if (
        typeof dto.parentUnitId !== "string" ||
        dto.parentUnitId.trim().length === 0
      ) {
        throw new BadRequestException(
          "parentUnitId must be a non-empty string when provided.",
        );
      }
      parentUnitId = dto.parentUnitId.trim();
    }
    const correlationId = resolveCorrelationUuid(dto?.correlationId);

    const newUnitId = randomUUID();

    if (parentUnitId) {
      if (parentUnitId === newUnitId) {
        throw new BadRequestException(
          "OrganizationUnit cannot be its own parent.",
        );
      }

      const parentUnit = (await this.prisma.organizationUnit.findUnique({
        where: { id: parentUnitId },
      })) as OrganizationUnitRecordLike | null;

      if (!parentUnit) {
        throw new NotFoundException(
          `Parent OrganizationUnit "${parentUnitId}" not found.`,
        );
      }
      if (parentUnit.organizationId !== actor.organizationId) {
        throw new ForbiddenException(
          "Cannot link OrganizationUnit to a parent outside your organization.",
        );
      }
    }

    const now = new Date();
    const created = await this.prisma.$transaction(async (tx: any) => {
      const unit = (await tx.organizationUnit.create({
        data: {
          id: newUnitId,
          organizationId: actor.organizationId,
          parentUnitId,
          name,
          unitType,
          status: "ACTIVE",
          createdAt: now,
        },
      })) as OrganizationUnitRecordLike;

      await this.recordAuditEvent(tx, {
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "ORGANIZATION_UNIT_CREATED",
        resourceType: "OrganizationUnit",
        resourceId: unit.id,
        outcome: "SUCCESS",
        correlationId,
        metadata: {
          name: unit.name,
          parentUnitId: unit.parentUnitId,
          unitType: unit.unitType,
        },
      });

      return unit;
    });

    return this.toOrganizationUnitNodeDto(created);
  }

  public async createTeam(
    actor: ResolvedCustomerActorContext,
    dto: CreateTeamDto,
  ): Promise<TeamScopeDto> {
    if (actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") {
      throw new ForbiddenException(
        "Only SUPER_ADMIN or ADMIN may create Teams.",
      );
    }

    this.assertNoCallerTenancySpoof(dto);
    const name = this.requireNonEmptyString(dto?.name, "name", 150);
    const organizationUnitId = this.requireNonEmptyString(
      dto?.organizationUnitId,
      "organizationUnitId",
    );
    const correlationId = resolveCorrelationUuid(dto?.correlationId);

    const targetUnit = (await this.prisma.organizationUnit.findUnique({
      where: { id: organizationUnitId },
    })) as OrganizationUnitRecordLike | null;

    if (!targetUnit) {
      throw new NotFoundException(
        `OrganizationUnit "${organizationUnitId}" not found.`,
      );
    }
    if (targetUnit.organizationId !== actor.organizationId) {
      throw new ForbiddenException(
        "Cannot create a Team inside an OrganizationUnit outside your organization.",
      );
    }

    if (actor.role === "ADMIN") {
      const allUnits = (await this.prisma.organizationUnit.findMany({
        where: { organizationId: actor.organizationId },
      })) as OrganizationUnitRecordLike[];
      const expandedScope = resolveDescendantOrganizationUnitIds(
        actor.organizationUnitScopeIds,
        allUnits.map((u) => this.toOrganizationUnitNodeDto(u)),
      );
      if (!expandedScope.includes(organizationUnitId)) {
        throw new ForbiddenException(
          "ADMIN cannot create a Team in an OrganizationUnit outside assigned scope.",
        );
      }
    }

    const now = new Date();
    const created = await this.prisma.$transaction(async (tx: any) => {
      const team = (await tx.team.create({
        data: {
          id: randomUUID(),
          organizationId: actor.organizationId,
          organizationUnitId,
          name,
          status: "ACTIVE",
          createdAt: now,
        },
      })) as TeamRecordLike;

      await this.recordAuditEvent(tx, {
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "TEAM_CREATED",
        resourceType: "Team",
        resourceId: team.id,
        outcome: "SUCCESS",
        correlationId,
        metadata: {
          name: team.name,
          organizationUnitId: team.organizationUnitId,
        },
      });

      return team;
    });

    return this.toTeamScopeDto(created);
  }

  /* -------------------------------------------------------------------------- */
  /* Internal Helpers                                                           */
  /* -------------------------------------------------------------------------- */

  private async loadScopedOrganizationHierarchy(
    actor: ResolvedCustomerActorContext,
  ): Promise<{
    readonly organizationUnits: OrganizationUnitNodeDto[];
    readonly teams: TeamScopeDto[];
  }> {
    const now = new Date();
    const readHierarchy = async (client: any) => {
      const allUnitsRaw = (await client.organizationUnit.findMany({
        where: { organizationId: actor.organizationId },
        orderBy: { createdAt: "asc" },
      })) as OrganizationUnitRecordLike[];
      const allTeamsRaw = (await client.team.findMany({
        where: { organizationId: actor.organizationId },
        include: {
          teamLeaderAssignmentByTeamId: {
            where: { status: "ACTIVE" },
          },
        },
        orderBy: { createdAt: "asc" },
      })) as TeamRecordLike[];
      return { allUnitsRaw, allTeamsRaw };
    };

    // Finding #9: Read both collections from a single RepeatableRead snapshot so a
    // concurrently created Team never references an OrganizationUnit absent from the response.
    const { allUnitsRaw, allTeamsRaw } =
      typeof this.prisma.$transaction === "function"
        ? await (this.prisma.$transaction as (
            fn: (tx: any) => Promise<{
              allUnitsRaw: OrganizationUnitRecordLike[];
              allTeamsRaw: TeamRecordLike[];
            }>,
            opts?: { isolationLevel?: string },
          ) => Promise<{
            allUnitsRaw: OrganizationUnitRecordLike[];
            allTeamsRaw: TeamRecordLike[];
          }>)(
            (tx) => readHierarchy(tx),
            { isolationLevel: "RepeatableRead" },
          )
        : await readHierarchy(this.prisma);

    const allUnits = allUnitsRaw.map((u) => this.toOrganizationUnitNodeDto(u));
    const allTeams = allTeamsRaw.map((t) => this.toTeamScopeDto(t, now));

    if (actor.role === "SUPER_ADMIN") {
      return { organizationUnits: allUnits, teams: allTeams };
    }

    if (actor.role === "ADMIN") {
      const allowedOuIds = new Set(
        resolveDescendantOrganizationUnitIds(
          actor.organizationUnitScopeIds,
          allUnits,
        ),
      );
      return {
        organizationUnits: allUnits.filter((u) => allowedOuIds.has(u.id)),
        teams: allTeams.filter((t) => allowedOuIds.has(t.organizationUnitId)),
      };
    }

    // TEAM_LEADER / MEMBER: strictly scoped to active teamScopeIds and their OUs
    const allowedTeamIds = new Set(actor.teamScopeIds);
    const scopedTeams = allTeams.filter((t) => allowedTeamIds.has(t.id));
    const allowedOuIds = new Set<string>([
      ...actor.organizationUnitScopeIds,
      ...scopedTeams.map((t) => t.organizationUnitId),
    ]);

    return {
      organizationUnits: allUnits.filter((u) => allowedOuIds.has(u.id)),
      teams: scopedTeams,
    };
  }

  private assertPlatformSuperAdmin(
    actor: ResolvedPlatformActorContext,
    targetTenantId?: string,
  ): void {
    if (actor.domain !== "PLATFORM" || actor.role !== "PLATFORM_SUPER_ADMIN") {
      throw new ForbiddenException(
        "Only PLATFORM_SUPER_ADMIN may perform this tenant operation.",
      );
    }
    if (!targetTenantId) {
      if (actor.scopeType !== "PLATFORM") {
        throw new ForbiddenException(
          "Platform-wide scope is required to create or provision new tenants.",
        );
      }
      return;
    }
    if (
      actor.scopeType !== "PLATFORM" &&
      !actor.tenantScopeIds.includes(targetTenantId)
    ) {
      throw new ForbiddenException(
        "Platform operator is not scoped to mutate this tenant.",
      );
    }
  }

  private async ensureInitialSuperAdminInvitation(params: {
    readonly actor: ResolvedPlatformActorContext;
    readonly organizationId: string;
    readonly tenantId: string;
    readonly initialSuperAdminEmail: string | null;
    readonly correlationId: string;
    readonly now: Date;
  }): Promise<{
    readonly invitation?: InvitationCreatedResponseDto;
    readonly deliveryStatus: InvitationDeliveryStatus;
  }> {
    if (!params.initialSuperAdminEmail) {
      return { deliveryStatus: "NOT_REQUESTED" };
    }

    const existingInvite = (await this.prisma.customerInvitation?.findFirst?.({
      where: {
        organizationId: params.organizationId,
        intendedRole: "SUPER_ADMIN",
        OR: [
          { status: { in: ["ACCEPTED", "CONSUMED"] } },
          { status: "PENDING", expiresAt: { gt: new Date() } },
        ],
      },
      orderBy: { expiresAt: "desc" },
    })) as
      | {
          readonly id: string;
          readonly inviteeEmail: string;
          readonly intendedRole: "SUPER_ADMIN";
          readonly expiresAt: Date;
        }
      | null
      | undefined;

    if (existingInvite) {
      if (
        existingInvite.inviteeEmail.toLowerCase() !==
        params.initialSuperAdminEmail.toLowerCase()
      ) {
        throw new ConflictException(
          "An initial SUPER_ADMIN invitation already exists for a different email.",
        );
      }
      return {
        invitation: {
          invitationId: existingInvite.id,
          actorDomain: "CUSTOMER",
          email: existingInvite.inviteeEmail,
          targetRole: existingInvite.intendedRole,
          expiresAt: existingInvite.expiresAt.toISOString(),
        },
        deliveryStatus:
          process.env.NODE_ENV === "production"
            ? "DELIVERY_UNAVAILABLE_PENDING_OUTBOX_ADAPTER"
            : "DISPATCHED_DEV_OUTBOX",
      };
    }

    const existingUser = await this.prisma.user?.findFirst?.({
      where: { organizationId: params.organizationId },
      select: { id: true },
    });
    if (existingUser) {
      throw new ConflictException(
        "Organization already has an active user; initial SUPER_ADMIN onboarding is already complete.",
      );
    }

    const inviteResult =
      await this.customerAuth.createInitialSuperAdminInvitationByPlatformOperator(
        params.actor,
        {
          organizationId: params.organizationId,
          email: params.initialSuperAdminEmail,
          correlationId: params.correlationId,
          now: params.now,
        },
      );

    if (process.env.NODE_ENV === "production") {
      await this.recordAuditEvent(this.prisma, {
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: params.actor.actorId,
        tenantId: params.tenantId,
        organizationId: params.organizationId,
        action: "TENANT_ONBOARDING_INVITATION_DELIVERY_UNAVAILABLE",
        resourceType: "CustomerInvitation",
        resourceId: inviteResult.response.invitationId,
        outcome: "FAILED",
        reason: "Durable production email delivery adapter is not configured.",
        correlationId: params.correlationId,
        metadata: {
          invitationId: inviteResult.response.invitationId,
          targetRole: inviteResult.response.targetRole,
        },
      });
      return {
        invitation: inviteResult.response,
        deliveryStatus: "DELIVERY_UNAVAILABLE_PENDING_OUTBOX_ADAPTER",
      };
    }

    return {
      invitation: inviteResult.response,
      deliveryStatus: "DISPATCHED_DEV_OUTBOX",
    };
  }

  private async hasServerVerifiedPaymentAndEligibility(
    tenantId: string,
    suspensionReason?: TenantSuspensionReason,
  ): Promise<boolean> {
    const now = new Date();
    const allowedStatuses =
      suspensionReason === "PAYMENT_FAILURE"
        ? ["ACTIVE"]
        : ["ACTIVE", "TRIALING"];

    const activeSubscription = (await this.prisma.subscription?.findFirst?.({
      where: {
        tenantId,
        status: { in: allowedStatuses },
      },
      orderBy: { startedAt: "desc" },
    })) as
      | {
          readonly id: string;
          readonly status?: string;
          readonly endedAt?: Date | null;
          readonly cancelAtPeriodEnd?: boolean;
          readonly periodEndsAt?: Date | null;
        }
      | null
      | undefined;

    if (!activeSubscription) {
      return false;
    }

    if (activeSubscription.endedAt && activeSubscription.endedAt <= now) {
      return false;
    }

    if (
      activeSubscription.cancelAtPeriodEnd &&
      activeSubscription.periodEndsAt &&
      activeSubscription.periodEndsAt <= now
    ) {
      return false;
    }

    const latestPaymentAttempt = (await this.prisma.paymentAttempt?.findFirst?.({
      where: {
        subscriptionId: activeSubscription.id,
      },
      orderBy: { attemptNo: "desc" },
    })) as
      | {
          readonly id: string;
          readonly status?: string;
          readonly attemptedAt?: Date | null;
        }
      | null
      | undefined;

    if (
      !latestPaymentAttempt?.status ||
      !["SUCCEEDED", "PAID", "COMPLETED"].includes(latestPaymentAttempt.status)
    ) {
      return false;
    }

    const latestSuspensionEvent = (await this.prisma.auditEvent?.findFirst?.({
      where: {
        resourceType: "Tenant",
        resourceId: tenantId,
        outcome: "SUCCESS",
        action: "TENANT_LIFECYCLE_SUSPENDED",
      },
      orderBy: { occurredAt: "desc" },
    })) as { readonly occurredAt?: Date } | null | undefined;

    if (
      latestSuspensionEvent?.occurredAt &&
      latestPaymentAttempt.attemptedAt &&
      new Date(latestPaymentAttempt.attemptedAt) <
        new Date(latestSuspensionEvent.occurredAt)
    ) {
      return false;
    }

    return true;
  }

  private async resolveLatestLifecycleUpdatedAt(
    tenant: TenantRecordLike,
  ): Promise<Date> {
    const latestEvent = (await this.prisma.auditEvent?.findFirst?.({
      where: {
        resourceType: "Tenant",
        resourceId: tenant.id,
        outcome: "SUCCESS",
        action: { startsWith: "TENANT_LIFECYCLE_" },
      },
      orderBy: { occurredAt: "desc" },
    })) as { readonly occurredAt?: Date } | null | undefined;

    const candidates = [
      tenant.createdAt.getTime(),
      tenant.activatedAt ? tenant.activatedAt.getTime() : 0,
      tenant.deactivatedAt ? tenant.deactivatedAt.getTime() : 0,
      latestEvent?.occurredAt ? new Date(latestEvent.occurredAt).getTime() : 0,
    ];
    return new Date(Math.max(...candidates));
  }

  private requireValidEmail(value: unknown, field: string): string {
    const raw = this.requireNonEmptyString(value, field, 255);
    const normalized = raw.toLowerCase();
    if (normalized.length > 255) {
      throw new BadRequestException(
        `${field} must be at most 255 characters after normalization.`,
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new BadRequestException(`${field} must be a valid email address.`);
    }
    return normalized;
  }

  private isUniqueConstraintViolation(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { readonly code?: unknown }).code === "P2002"
    );
  }

  private assertPlatformReader(actor: ResolvedPlatformActorContext): void {
    if (
      actor.domain !== "PLATFORM" ||
      (actor.role !== "PLATFORM_SUPER_ADMIN" &&
        actor.role !== "SUPPORT_AGENT" &&
        actor.role !== "OPERATIONS_AGENT")
    ) {
      throw new ForbiddenException(
        "Platform operator role is not permitted to read tenant records.",
      );
    }
  }

  private assertNoCallerTenancySpoof(payload: unknown): void {
    if (payload && typeof payload === "object") {
      const record = payload as Record<string, unknown>;
      if ("tenantId" in record || "organizationId" in record) {
        throw new BadRequestException(
          "tenantId and organizationId must be derived from server actor context, not supplied by caller.",
        );
      }
    }
  }

  private requireNonEmptyString(
    value: unknown,
    field: string,
    maxLength?: number,
  ): string {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new BadRequestException(`${field} is required.`);
    }
    const trimmed = value.trim();
    if (maxLength && trimmed.length > maxLength) {
      throw new BadRequestException(
        `${field} must be at most ${maxLength} characters.`,
      );
    }
    return trimmed;
  }

  private async recordAuditEvent(
    target: { readonly auditEvent: { create(args: { data: Record<string, unknown> }): Promise<unknown> } },
    input: Omit<AuditEventWriteInput, "correlationId" | "resourceId"> & {
      readonly correlationId?: string;
      readonly resourceId?: string | null;
    },
  ): Promise<void> {
    const correlationId = resolveCorrelationUuid(input.correlationId);
    const resourceId = resolveResourceUuid(input.resourceId);
    const occurredAt = input.occurredAt ?? new Date().toISOString();

    const sanitizedReason =
      typeof input.reason === "string"
        ? redactSensitiveString(input.reason)
        : null;

    const envelope: AuditEventWriteInput = {
      actorDomain: input.actorDomain,
      actorUserId: input.actorUserId ?? null,
      actorPlatformOperatorId: input.actorPlatformOperatorId ?? null,
      systemActorKey: input.systemActorKey ?? null,
      tenantId: input.tenantId ?? null,
      organizationId: input.organizationId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId,
      outcome: input.outcome,
      reason: sanitizedReason,
      correlationId,
      occurredAt,
      metadata: input.metadata ?? {},
    };

    const validation = validateAuditEventEnvelope(envelope);
    if (!validation.valid) {
      throw new Error(
        `Invalid AuditEvent envelope (${input.action}): ${validation.errors.join("; ")}`,
      );
    }

    await target.auditEvent.create({
      data: {
        actorDomain: envelope.actorDomain,
        actorUserId: envelope.actorUserId ?? null,
        actorPlatformOperatorId: envelope.actorPlatformOperatorId ?? null,
        systemActorKey: envelope.systemActorKey ?? null,
        tenantId: envelope.tenantId ?? null,
        organizationId: envelope.organizationId ?? null,
        action: envelope.action,
        resourceType: envelope.resourceType,
        resourceId,
        outcome: envelope.outcome,
        reason: sanitizedReason,
        correlationId,
        metadata: validation.sanitizedMetadata ?? {},
        occurredAt: new Date(occurredAt),
      },
    });
  }

  private toTenantSummaryDto(
    tenant: TenantRecordLike,
    organization: OrganizationRecordLike | null,
    latestLifecycleTimestamp?: Date,
  ): TenantSummaryDto {
    const updatedAtMillis = Math.max(
      tenant.createdAt.getTime(),
      tenant.activatedAt ? tenant.activatedAt.getTime() : 0,
      tenant.deactivatedAt ? tenant.deactivatedAt.getTime() : 0,
      latestLifecycleTimestamp ? latestLifecycleTimestamp.getTime() : 0,
    );
    return {
      id: tenant.id,
      code: tenant.tenantCode,
      displayName: organization?.name ?? tenant.tenantCode,
      lifecycleState: tenant.lifecycleState,
      organizationId: organization?.id ?? "",
      suspensionReason:
        (tenant.suspensionReason as TenantSuspensionReason | null) ?? null,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: new Date(updatedAtMillis).toISOString(),
    };
  }

  private toOrganizationContextDto(
    organization: OrganizationRecordLike,
    tenant: TenantRecordLike,
  ): OrganizationContextDto {
    return {
      id: organization.id,
      tenantId: organization.tenantId,
      code: tenant.tenantCode,
      name: organization.name,
      timezone: organization.timezone,
      ...(organization.industry ? { industryDomain: organization.industry } : {}),
      tenantLifecycleState: tenant.lifecycleState,
    };
  }

  private toOrganizationUnitNodeDto(
    unit: OrganizationUnitRecordLike,
  ): OrganizationUnitNodeDto {
    return {
      id: unit.id,
      organizationId: unit.organizationId,
      parentOrganizationUnitId: unit.parentUnitId ?? null,
      code: unit.unitType,
      name: unit.name,
    };
  }

  private toTeamScopeDto(team: TeamRecordLike, now = new Date()): TeamScopeDto {
    const activeLeader = team.teamLeaderAssignmentByTeamId?.find(
      (a) =>
        a.status === "ACTIVE" &&
        (!a.startAt || a.startAt <= now) &&
        (!a.endAt || a.endAt > now),
    );
    return {
      id: team.id,
      organizationId: team.organizationId,
      organizationUnitId: team.organizationUnitId,
      code: team.id,
      name: team.name,
      activeTeamLeaderUserId: activeLeader?.teamLeaderUserId ?? null,
    };
  }
}
