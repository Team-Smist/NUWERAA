import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  ResolvedCustomerActorContext,
  SemanticVariableValueBatch,
} from '@nuweraa/shared';
import { randomUUID } from 'crypto';
import { AlertsService } from '../alerts/alerts.service';
import { PrismaService } from '../prisma/prisma.service';
import { KpiEngineService } from './kpi-engine.service';
import { KpiBreachService } from './kpi-breach.service';
import { KpiOwnershipValidator } from './kpi-ownership.validator';
import {
  buildKpiBreachDetectedFact,
  resolveM02SemanticBatchesToKpiInputs,
  SemanticInputProvenance,
} from './kpi-contracts.adapter';
import {
  KpiPeriodType,
  KpiCalculationOutcome,
  KpiOwnershipIntegrityError,
  KpiStatusCode,
  KPIObservationInput,
  KPIObservation,
  KPIStatus,
  KPIAssignment,
  KPITarget,
  KPIDefinitionVersion,
  KPIFormulaVariable,
  KPIEvaluationResponse,
  KPIEvaluationRun,
  KPIEvaluationRunResult,
  TenantAssignmentEvaluationOutcome,
  TenantIsolationViolationError,
  TargetNotFoundError,
  ProcessingError,
  ThresholdMode,
} from './kpi.types';

/**
 * Must be supplied by the server-side authentication/authorization layer.
 * Never deserialize this context from request-body or query parameters.
 */
export type AuthenticatedRequestContext = ResolvedCustomerActorContext;

export interface SystemExecutionContext {
  isSystemJob: true;
  systemActorKey: 'kpi-engine-evaluation-lifecycle';
  tenantId: string;
}

export type EvaluationExecutionContext =
  | AuthenticatedRequestContext
  | SystemExecutionContext;

export interface EvaluateAssignmentParams {
  assignmentId: string;
  periodStart: Date;
  periodEnd: Date;
  periodType?: KpiPeriodType;
  observations?: KPIObservationInput[];
  /** Optional M02 D-05 semantic variable batches; validated before formula evaluation. */
  semanticBatches?: readonly SemanticVariableValueBatch[];
  referenceNowIso?: string;
  configVersion?: string;
  staleWindowDays?: number;
  context: EvaluationExecutionContext;
}

export interface EvaluateTenantParams {
  periodStart: Date;
  periodEnd: Date;
  periodType?: KpiPeriodType;
  configVersion?: string;
  staleWindowDays?: number;
  context: EvaluationExecutionContext;
}

export interface UpsertVerifiedKpiStatusParams {
  assignmentId: string;
  targetId: string;
  /** Nullable per OWN-033 (e.g. NO_DATA / STALE / PROCESSING_ERROR without an observation link). */
  observationId?: string | null;
  periodStart: Date;
  periodEnd: Date;
  periodType?: KpiPeriodType;
  status: KpiStatusCode;
  configVersion?: string;
  context: EvaluationExecutionContext;
}

@Injectable()
export class KpiEvaluationLifecycleService {
  private readonly logger = new Logger(KpiEvaluationLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: KpiEngineService,
    private readonly breachService: KpiBreachService,
    @Optional()
    private readonly ownershipValidator: KpiOwnershipValidator = new KpiOwnershipValidator(),
    @Optional() private readonly alertsService?: AlertsService
  ) {}

  private isSystemExecutionContext(
    context: EvaluationExecutionContext
  ): context is SystemExecutionContext {
    return (
      'isSystemJob' in context &&
      context.isSystemJob === true &&
      context.systemActorKey === 'kpi-engine-evaluation-lifecycle'
    );
  }

  private async validateCustomerContext(
    context: AuthenticatedRequestContext,
    organizationId: string,
    requiredPermission: 'VIEW' | 'ADMINISTER'
  ): Promise<void> {
    if (context.domain !== 'CUSTOMER' || !context.actorId) {
      throw new TenantIsolationViolationError('A trusted customer actor context is required');
    }
    if (context.organizationId !== organizationId) {
      throw new TenantIsolationViolationError(
        `Organization mismatch: resolved organization "${organizationId}" does not match authenticated context organization "${context.organizationId}"`
      );
    }
    if (!Array.isArray(context.permissionCodes) || !context.permissionCodes.includes(requiredPermission)) {
      throw new TenantIsolationViolationError(
        `Actor "${context.actorId}" lacks required permission "${requiredPermission}" for KPI lifecycle access`
      );
    }
    if (!Array.isArray(context.organizationUnitScopeIds) || !Array.isArray(context.teamScopeIds)) {
      throw new TenantIsolationViolationError('Resolved actor context is missing scope information');
    }

    const actorUser = await this.prisma.user.findFirst({
      where: { id: context.actorId, organizationId },
    });
    if (!actorUser) {
      throw new TenantIsolationViolationError(
        `Actor user "${context.actorId}" is not an active member of organization "${organizationId}"`
      );
    }
  }

  private isAssignmentWithinScope(
    context: AuthenticatedRequestContext,
    assignment: any
  ): boolean {
    const targetUnitId = assignment.targetOrganizationUnitId ?? null;
    const targetTeamId = assignment.targetTeamId ?? null;
    const targetMemberUserId = assignment.targetMemberUserId ?? null;
    const targetTeamLeaderUserId = assignment.targetTeamLeaderUserId ?? null;

    switch (context.role) {
      case 'SUPER_ADMIN':
        return true;
      case 'ADMIN':
        // Admins never receive organization-wide assignments; their resolved scope
        // contains explicitly assigned units and authorized teams (including descendants).
        return assignment.targetType !== 'ORGANIZATION' && (
          (targetUnitId !== null && context.organizationUnitScopeIds.includes(targetUnitId)) ||
          (targetTeamId !== null && context.teamScopeIds.includes(targetTeamId))
        );
      case 'TEAM_LEADER':
        return (
          (targetTeamId !== null && context.teamScopeIds.includes(targetTeamId)) ||
          (targetTeamLeaderUserId !== null && targetTeamLeaderUserId === context.actorId)
        );
      case 'MEMBER':
        return (
          (targetMemberUserId !== null && targetMemberUserId === context.actorId) ||
          (targetTeamId !== null && context.teamScopeIds.includes(targetTeamId))
        );
      default:
        return false;
    }
  }

  /**
   * Evaluates a single KPI assignment strictly scoped to the mandatory execution context.
   * Performs the complete lifecycle:
   * 1. Mandatory authenticated or explicit system context validation (F-07).
   * 2. Effective target and formula definition resolution (F-05).
   * 3. Deterministic formula calculation with period filtering (F-04).
   * 4. Atomic transactional persistence of Observation, Status, Breach, and AuditEvent (F-06).
   */
  public async evaluateAssignment(
    params: EvaluateAssignmentParams
  ): Promise<KPIEvaluationRunResult> {
    const startTime = Date.now();
    const {
      assignmentId,
      periodStart,
      periodEnd,
      periodType = KpiPeriodType.MONTHLY,
      configVersion = 'v1.0.0',
      staleWindowDays,
      context,
    } = params;

    if (!context || !context.tenantId) {
      throw new TenantIsolationViolationError(
        'Execution context with tenantId is mandatory for KPI evaluation'
      );
    }

    const tenantId = context.tenantId;

    // 1. Multi-Tenant Scoping: Resolve Organization by Tenant ID
    const organization = await this.prisma.organization.findUnique({
      where: { tenantId },
    });

    if (!organization) {
      throw new TenantIsolationViolationError(
        `Tenant "${tenantId}" not found or lacks an associated organization`
      );
    }

    // F-07: Audit Actor Identity Validation from mandatory context
    let actorDomain: 'SYSTEM' | 'CUSTOMER';
    let systemActorKey: string | null;
    let resolvedActorUserId: string | null;

    if (this.isSystemExecutionContext(context)) {
      if (context.systemActorKey !== 'kpi-engine-evaluation-lifecycle') {
        throw new TenantIsolationViolationError(
          `Invalid systemActorKey "${context.systemActorKey}" for system evaluation`
        );
      }
      actorDomain = 'SYSTEM';
      systemActorKey = context.systemActorKey;
      resolvedActorUserId = null;
    } else {
      await this.validateCustomerContext(context, organization.id, 'ADMINISTER');

      actorDomain = 'CUSTOMER';
      systemActorKey = null;
      resolvedActorUserId = context.actorId;
    }

    // 2. Fetch KPIAssignment verifying organization ownership
    const assignmentRecord = await this.prisma.kPIAssignment.findFirst({
      where: {
        id: assignmentId,
        organizationId: organization.id,
      },
      include: {
        kpiDefinitionByKpiDefinitionId: true,
        organizationUnitByTargetOrganizationUnitId: true,
        teamByTargetTeamId: true,
        userByTargetMemberUserId: true,
        userByTargetTeamLeaderUserId: true,
        kpiTargetByAssignmentId: true,
      },
    });

    if (!assignmentRecord) {
      throw new TenantIsolationViolationError(
        `Assignment "${assignmentId}" not found for tenant "${tenantId}"`
      );
    }

    // NWR-OWN-017: Validate KPIAssignment target-shape exclusivity (XOR) and target Organization match
    await this.ownershipValidator.validateAssignmentTargetShapeAndOwnership({
      assignment: assignmentRecord,
      expectedOrganizationId: organization.id,
      db: this.prisma,
    });

    if (
      !this.isSystemExecutionContext(context) &&
      !this.isAssignmentWithinScope(context, assignmentRecord)
    ) {
      throw new TenantIsolationViolationError(
        `Actor is not authorized to evaluate KPI assignment "${assignmentId}" within the resolved role and scope`
      );
    }

    const pStart = periodStart.getTime();
    const pEnd = periodEnd.getTime();

    if (Number.isNaN(pStart) || Number.isNaN(pEnd) || pEnd < pStart) {
      throw new ProcessingError(
        `Invalid evaluation period [${String(periodStart)} - ${String(periodEnd)}]: periodEnd must be >= periodStart`
      );
    }

    /**
     * Half-open [effectiveFrom, effectiveTo) interval helpers:
     * - Two successive windows [Jan 1, Mar 1) and [Mar 1, Jun 1) share boundary instant Mar 1
     *   without overlapping.
     * - For non-empty periods (pStart < pEnd), [effFrom, effTo) overlaps [pStart, pEnd] iff
     *   effFrom < pEnd && (effTo === null || effTo > pStart), and covers the entire period iff
     *   effFrom <= pStart && (effTo === null || effTo >= pEnd).
     * - For single-instant / single-date periods (pStart === pEnd), membership in [effFrom, effTo)
     *   is effFrom <= pStart && (effTo === null || effTo > pStart).
     */
    const doesEffectiveRangeOverlapPeriod = (effFrom: number, effTo: number | null): boolean => {
      if (pStart === pEnd) {
        return effFrom <= pStart && (effTo === null || effTo > pStart);
      }
      return effFrom < pEnd && (effTo === null || effTo > pStart);
    };

    const doesEffectiveRangeCoverPeriod = (effFrom: number, effTo: number | null): boolean => {
      if (pStart === pEnd) {
        return effFrom <= pStart && (effTo === null || effTo > pStart);
      }
      return effFrom <= pStart && (effTo === null || effTo >= pEnd);
    };

    // F-05: Resolve active and effective KPIDefinitionVersion and Formula Variables
    const definitionVersions = this.prisma.kPIDefinitionVersion.findMany
      ? await this.prisma.kPIDefinitionVersion.findMany({
          where: {
            kpiDefinitionId: assignmentRecord.kpiDefinitionId,
            status: 'ACTIVE',
          },
          include: {
            kpiDefinitionByKpiDefinitionId: true,
            kpiFormulaVariableByDefinitionVersionId: {
              include: {
                semanticVariableBySemanticVariableId: true,
              },
            },
          },
        })
      : [
          await this.prisma.kPIDefinitionVersion.findFirst({
            where: {
              kpiDefinitionId: assignmentRecord.kpiDefinitionId,
              status: 'ACTIVE',
            },
            include: {
              kpiDefinitionByKpiDefinitionId: true,
              kpiFormulaVariableByDefinitionVersionId: {
                include: {
                  semanticVariableBySemanticVariableId: true,
                },
              },
            },
          }),
        ].filter(Boolean);

    // F-05 & Issue #46: Strict Half-Open [effectiveFrom, effectiveTo) Coverage for KPIDefinitionVersion
    const overlappingVersions = (definitionVersions || []).filter((v: any) => {
      const effFrom = new Date(v.effectiveFrom).getTime();
      const effTo = v.effectiveTo ? new Date(v.effectiveTo).getTime() : null;
      return doesEffectiveRangeOverlapPeriod(effFrom, effTo);
    });

    const fullCoverageVersions = overlappingVersions.filter((v: any) => {
      const effFrom = new Date(v.effectiveFrom).getTime();
      const effTo = v.effectiveTo ? new Date(v.effectiveTo).getTime() : null;
      return doesEffectiveRangeCoverPeriod(effFrom, effTo);
    });

    if (overlappingVersions.length > 1) {
      throw new ProcessingError(
        `Ambiguous definition version configuration: found ${overlappingVersions.length} overlapping active KPIDefinitionVersions for KPI Definition "${assignmentRecord.kpiDefinitionId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    if (overlappingVersions.length > 0 && fullCoverageVersions.length === 0) {
      throw new ProcessingError(
        `Partial period coverage is not permitted: KPIDefinitionVersion for "${assignmentRecord.kpiDefinitionId}" does not cover entire period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    if (fullCoverageVersions.length === 0) {
      throw new ProcessingError(
        `No active and effective KPIDefinitionVersion found for KPI Definition "${assignmentRecord.kpiDefinitionId}" covering entire period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    const definitionVersionRecord = fullCoverageVersions[0];

    // OWN-030: Validate KPIFormulaVariable -> SemanticVariable Organization coherence with KPIDefinition
    await this.ownershipValidator.validateFormulaVariablesOrganizationCoherence({
      definitionVersion: definitionVersionRecord,
      formulaVariables:
        definitionVersionRecord.kpiFormulaVariableByDefinitionVersionId ?? [],
      expectedOrganizationId: organization.id,
      kpiDefinition: assignmentRecord.kpiDefinitionByKpiDefinitionId,
      db: this.prisma,
    });

    // F-05 & Issue #46: Strict Half-Open [effectiveFrom, effectiveTo) Coverage for KPITarget
    const targets = assignmentRecord.kpiTargetByAssignmentId ?? [];
    const overlappingTargets = targets.filter((t: any) => {
      const effFrom = new Date(t.effectiveFrom).getTime();
      const effTo = t.effectiveTo ? new Date(t.effectiveTo).getTime() : null;
      return doesEffectiveRangeOverlapPeriod(effFrom, effTo);
    });

    const fullCoverageTargets = overlappingTargets.filter((t: any) => {
      const effFrom = new Date(t.effectiveFrom).getTime();
      const effTo = t.effectiveTo ? new Date(t.effectiveTo).getTime() : null;
      return doesEffectiveRangeCoverPeriod(effFrom, effTo);
    });

    if (overlappingTargets.length > 1) {
      throw new ProcessingError(
        `Ambiguous target configuration: found ${overlappingTargets.length} overlapping valid KPITargets for assignment "${assignmentId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    if (overlappingTargets.length > 0 && fullCoverageTargets.length === 0) {
      throw new ProcessingError(
        `Partial period coverage is not permitted: KPITarget for assignment "${assignmentId}" does not cover entire period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    if (fullCoverageTargets.length === 0) {
      throw new TargetNotFoundError(
        `No effective KPITarget found for assignment "${assignmentId}" covering entire period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    const effectiveTargetRecord = fullCoverageTargets[0];

    // Map DB models to strongly-typed engine interfaces
    const assignment: KPIAssignment = {
      id: assignmentRecord.id,
      organizationId: assignmentRecord.organizationId,
      kpiDefinitionId: assignmentRecord.kpiDefinitionId,
      targetType: assignmentRecord.targetType as any,
      createdByUserId: assignmentRecord.createdByUserId,
      status: assignmentRecord.status,
      effectiveFrom: assignmentRecord.effectiveFrom,
      effectiveTo: assignmentRecord.effectiveTo,
    };

    const target: KPITarget = {
      id: effectiveTargetRecord.id,
      assignmentId: effectiveTargetRecord.assignmentId,
      versionNo: effectiveTargetRecord.versionNo,
      targetValue: Number(effectiveTargetRecord.targetValue),
      thresholdMode: effectiveTargetRecord.thresholdMode as ThresholdMode,
      comparisonOperator: effectiveTargetRecord.comparisonOperator,
      direction: effectiveTargetRecord.direction,
      warningThreshold: Number(effectiveTargetRecord.warningThreshold),
      criticalThreshold: Number(effectiveTargetRecord.criticalThreshold),
      inclusive: effectiveTargetRecord.inclusive,
      thresholdUnit: effectiveTargetRecord.thresholdUnit,
      effectiveFrom: effectiveTargetRecord.effectiveFrom,
      effectiveTo: effectiveTargetRecord.effectiveTo,
    };

    const definitionVersion: KPIDefinitionVersion = {
      id: definitionVersionRecord.id,
      kpiDefinitionId: definitionVersionRecord.kpiDefinitionId,
      versionNo: definitionVersionRecord.versionNo,
      formulaDsl: definitionVersionRecord.formulaDsl,
      aggregation: definitionVersionRecord.aggregation as any,
      effectiveFrom: definitionVersionRecord.effectiveFrom,
      effectiveTo: definitionVersionRecord.effectiveTo,
      status: definitionVersionRecord.status,
    };

    const formulaVariables: KPIFormulaVariable[] = (
      definitionVersionRecord.kpiFormulaVariableByDefinitionVersionId ?? []
    ).map((fv: any) => ({
      id: fv.id,
      definitionVersionId: fv.definitionVersionId,
      semanticVariableId: fv.semanticVariableId,
      variableAlias: fv.variableAlias,
      isRequired: fv.isRequired,
    }));

    // Map optional scope attributes on assignment for downstream D-06 breach fact emission
    assignment.targetOrganizationUnitId = assignmentRecord.targetOrganizationUnitId ?? null;
    assignment.targetTeamId = assignmentRecord.targetTeamId ?? null;
    assignment.targetMemberUserId = assignmentRecord.targetMemberUserId ?? null;
    assignment.targetTeamLeaderUserId = assignmentRecord.targetTeamLeaderUserId ?? null;

    // 5. Resolve Observations (direct KPIObservationInput[] or M02 D-05 SemanticVariableValueBatch[])
    let semanticProvenance: SemanticInputProvenance | undefined;
    let evalResponse: KPIEvaluationResponse;

    if (params.semanticBatches !== undefined) {
      const semanticResolution = resolveM02SemanticBatchesToKpiInputs({
        tenantId,
        organizationId: organization.id,
        formulaVariables,
        batches: params.semanticBatches,
        referenceNowIso: params.referenceNowIso,
      });
      semanticProvenance = semanticResolution.provenance;

      if (!semanticResolution.eligibleForEvaluation) {
        const fallbackOutcome =
          semanticResolution.fallbackOutcome ?? KpiCalculationOutcome.NO_DATA;
        const fallbackStatus =
          semanticResolution.fallbackStatusCode ?? KpiStatusCode.NO_DATA;
        const fallbackObsId = randomUUID();
        const fallbackStatusId = randomUUID();
        const now = new Date();
        evalResponse = {
          observation: {
            id: fallbackObsId,
            assignmentId: assignment.id,
            definitionVersionId: definitionVersion.id,
            targetId: target.id,
            periodType,
            periodStart,
            periodEnd,
            value: null,
            calculationOutcome: fallbackOutcome,
            dataFreshness:
              fallbackOutcome === KpiCalculationOutcome.STALE
                ? 'STALE'
                : fallbackOutcome === KpiCalculationOutcome.NO_DATA
                  ? 'NO_DATA'
                  : 'ERROR',
            calculatedAt: null,
            configVersion,
          },
          status: {
            id: fallbackStatusId,
            assignmentId: assignment.id,
            observationId: fallbackObsId,
            targetId: target.id,
            periodType,
            periodStart,
            periodEnd,
            status: fallbackStatus,
            configVersion,
            evaluatedAt: now,
          },
          breach: null,
          calculatedValue: null,
          outcome: fallbackOutcome,
          statusCode: fallbackStatus,
          reason: semanticResolution.reason,
        };
      } else {
        evalResponse = this.engine.evaluate({
          assignment,
          target,
          definitionVersion,
          formulaVariables,
          observations: semanticResolution.observations,
          periodStart,
          periodEnd,
          periodType,
          configVersion,
          staleWindowDays,
        });
      }
    } else {
      const observations = params.observations ?? [];
      evalResponse = this.engine.evaluate({
        assignment,
        target,
        definitionVersion,
        formulaVariables,
        observations,
        periodStart,
        periodEnd,
        periodType,
        configVersion,
        staleWindowDays,
      });
    }

    const durationMs = Date.now() - startTime;
    const observationId = evalResponse.observation.id;
    const runId = randomUUID();

    // F-06 & Issue #46: Atomic Transaction with Retry Idempotency
    // Wrap KPIObservation reuse/creation, KPIStatus upsert, immutable KPIBreach deduplication/creation,
    // and AuditEvent creation inside a single Prisma $transaction block.
    const {
      persistedObservation,
      persistedStatus,
      breachResult,
      isIdempotentReplay,
    } = await this.prisma.$transaction(async (tx: any) => {
      // Transactional re-verification of NWR-OWN-017 and OWN-030 inside $transaction
      await this.ownershipValidator.validateAssignmentTargetShapeAndOwnership({
        assignment: assignmentRecord,
        expectedOrganizationId: organization.id,
        db: tx,
      });
      await this.ownershipValidator.validateFormulaVariablesOrganizationCoherence({
        definitionVersion: definitionVersionRecord,
        formulaVariables:
          definitionVersionRecord.kpiFormulaVariableByDefinitionVersionId ?? [],
        expectedOrganizationId: organization.id,
        kpiDefinition: assignmentRecord.kpiDefinitionByKpiDefinitionId,
        db: tx,
      });

      // A. Check for an existing identical KPIObservation for this exact evaluation identity (retry idempotency)
      const existingObservationRecord = tx.kPIObservation?.findFirst
        ? await tx.kPIObservation.findFirst({
            where: {
              assignmentId: assignment.id,
              definitionVersionId: definitionVersion.id,
              targetId: target.id,
              periodType,
              periodStart,
              periodEnd,
              configVersion,
            },
            orderBy: {
              calculatedAt: 'desc',
            },
          })
        : null;

      const existingNumericValue =
        existingObservationRecord &&
        existingObservationRecord.value !== null &&
        existingObservationRecord.value !== undefined
          ? Number(existingObservationRecord.value)
          : null;

      const valuesMatch =
        (existingNumericValue === null && evalResponse.calculatedValue === null) ||
        (existingNumericValue !== null &&
          evalResponse.calculatedValue !== null &&
          Math.abs(existingNumericValue - evalResponse.calculatedValue) <= 1e-9);

      const replayDetected =
        Boolean(existingObservationRecord) &&
        existingObservationRecord.calculationOutcome === evalResponse.outcome &&
        existingObservationRecord.dataFreshness ===
          evalResponse.observation.dataFreshness &&
        valuesMatch;

      // NWR-OWN-018 (OWN-032): Multi-parent KPIObservation coherence check before persistence
      await this.ownershipValidator.validateObservationMultiParentCoherence({
        observationCandidate: {
          id: replayDetected ? existingObservationRecord.id : observationId,
          assignmentId: assignment.id,
          definitionVersionId: definitionVersion.id,
          targetId: target.id,
          periodType,
          periodStart,
          periodEnd,
          calculationOutcome: evalResponse.outcome,
          configVersion,
        },
        assignment: assignmentRecord,
        definitionVersion: definitionVersionRecord,
        target: effectiveTargetRecord,
        expectedOrganizationId: organization.id,
        existingObservation: replayDetected ? existingObservationRecord : null,
        db: tx,
      });

      const observationRecord = replayDetected
        ? existingObservationRecord
        : await tx.kPIObservation.create({
            data: {
              id: observationId,
              assignmentId: assignment.id,
              definitionVersionId: definitionVersion.id,
              targetId: target.id,
              periodType,
              periodStart,
              periodEnd,
              value:
                evalResponse.calculatedValue !== null
                  ? evalResponse.calculatedValue
                  : null,
              calculationOutcome: evalResponse.outcome,
              dataFreshness: evalResponse.observation.dataFreshness,
              calculatedAt: new Date(),
              configVersion,
            },
          });

      const observationData: KPIObservation = {
        id: observationRecord.id,
        assignmentId: observationRecord.assignmentId,
        definitionVersionId: observationRecord.definitionVersionId,
        targetId: observationRecord.targetId,
        periodType: observationRecord.periodType as KpiPeriodType,
        periodStart: observationRecord.periodStart,
        periodEnd: observationRecord.periodEnd,
        value:
          observationRecord.value !== null
            ? Number(observationRecord.value)
            : null,
        calculationOutcome:
          observationRecord.calculationOutcome as KpiCalculationOutcome,
        dataFreshness: observationRecord.dataFreshness,
        calculatedAt: observationRecord.calculatedAt,
        configVersion: observationRecord.configVersion,
      };

      // OWN-033: Multi-parent KPIStatus coherence check before upsert
      await this.ownershipValidator.validateStatusMultiParentCoherence({
        statusCandidate: {
          id: evalResponse.status.id,
          assignmentId: assignment.id,
          observationId: observationRecord.id,
          targetId: target.id,
          periodType,
          periodStart,
          periodEnd,
          status: evalResponse.statusCode,
          configVersion,
        },
        assignment: assignmentRecord,
        target: effectiveTargetRecord,
        observation: observationData,
        expectedOrganizationId: organization.id,
        db: tx,
      });

      // B. Persist KPIStatus (Upsert per assignment & period unique constraint)
      const statusRecord = await tx.kPIStatus.upsert({
        where: {
          assignmentId_periodType_periodStart_periodEnd: {
            assignmentId: assignment.id,
            periodType,
            periodStart,
            periodEnd,
          },
        },
        create: {
          id: evalResponse.status.id,
          assignmentId: assignment.id,
          observationId: observationRecord.id,
          targetId: target.id,
          periodType,
          periodStart,
          periodEnd,
          status: evalResponse.statusCode,
          configVersion,
          evaluatedAt: new Date(),
        },
        update: {
          observationId: observationRecord.id,
          targetId: target.id,
          status: evalResponse.statusCode,
          configVersion,
          evaluatedAt: new Date(),
        },
      });

      const statusData: KPIStatus = {
        id: statusRecord.id,
        assignmentId: statusRecord.assignmentId,
        observationId: statusRecord.observationId,
        targetId: statusRecord.targetId,
        periodType: statusRecord.periodType as KpiPeriodType,
        periodStart: statusRecord.periodStart,
        periodEnd: statusRecord.periodEnd,
        status: statusRecord.status as KpiStatusCode,
        configVersion: statusRecord.configVersion,
        evaluatedAt: statusRecord.evaluatedAt,
      };

      // C. Handle Target Breach Lifecycle (immutable creation; deduplicated on idempotent replay; NWR-OWN-019 target coherence)
      const breachRes = await this.breachService.handleBreachLifecycle({
        tenantId,
        assignmentId: assignment.id,
        target,
        observation: observationData,
        status: evalResponse.statusCode,
        calculatedValue: evalResponse.calculatedValue,
        configVersion,
        expectedOrganizationId: organization.id,
        tx,
      });

      // C2. Member 04 KPIBreach-to-Alert integration: create canonical Alert inside the same transaction
      if (breachRes.action === 'CREATED' && breachRes.breach && this.alertsService) {
        await this.alertsService.createAlertFromBreach({
          tenantId,
          organizationId: organization.id,
          assignmentId: assignment.id,
          observationId: observationData.id,
          breach: breachRes.breach,
          targetTeamId: assignment.targetTeamId ?? null,
          targetMemberUserId: assignment.targetMemberUserId ?? null,
          correlationId: runId,
          tx,
        });
      }

      // D. Audit Logging into AuditEvent table (inside transaction, never swallowed)
      await tx.auditEvent.create({
        data: {
          id: randomUUID(),
          actorDomain,
          systemActorKey,
          tenantId,
          organizationId: organization.id,
          actorUserId: resolvedActorUserId,
          action: 'KPI_EVALUATION_RUN',
          resourceType: 'KPIAssignment',
          resourceId: assignment.id,
          outcome: evalResponse.outcome,
          reason: evalResponse.reason ?? null,
          correlationId: runId,
          metadata: {
            formulaUsed: definitionVersion.formulaDsl,
            evaluatedValue: evalResponse.calculatedValue,
            durationMs,
            targetId: target.id,
            definitionVersionId: definitionVersion.id,
            statusCode: evalResponse.statusCode,
            breachAction: breachRes.action,
            isIdempotentReplay: replayDetected,
            actorDomain,
            ...(semanticProvenance ? { semanticProvenance } : {}),
          },
          occurredAt: new Date(),
        },
      });

      return {
        persistedObservation: observationData,
        persistedStatus: statusData,
        breachResult: breachRes,
        isIdempotentReplay: replayDetected,
      };
    });

    const evaluationRun: KPIEvaluationRun = {
      id: runId,
      tenantId,
      organizationId: organization.id,
      assignmentId: assignment.id,
      targetId: target.id,
      definitionVersionId: definitionVersion.id,
      formulaUsed: definitionVersion.formulaDsl,
      evaluatedValue: evalResponse.calculatedValue,
      statusOutcome: evalResponse.statusCode,
      durationMs,
      timestamp: new Date(),
      metadata: {
        outcome: evalResponse.outcome,
        periodType,
        periodStart: periodStart.toISOString(),
        periodEnd: periodEnd.toISOString(),
        breachAction: breachResult.action,
        isIdempotentReplay,
        reason: evalResponse.reason,
        ...(semanticProvenance ? { semanticProvenance } : {}),
      },
    };

    const rawResult: KPIEvaluationRunResult = {
      evaluationRun,
      observation: persistedObservation,
      status: persistedStatus,
      breachResult,
      isIdempotentReplay,
      calculatedValue: evalResponse.calculatedValue,
      outcome: evalResponse.outcome,
      statusCode: evalResponse.statusCode,
    };

    const kpiCode =
      assignmentRecord.kpiDefinitionByKpiDefinitionId?.code ?? 'KPI_UNKNOWN';
    rawResult.breachDetectedFact = buildKpiBreachDetectedFact({
      tenantId,
      organizationId: organization.id,
      organizationUnitId:
        assignmentRecord.targetOrganizationUnitId ??
        assignmentRecord.teamByTargetTeamId?.organizationUnitId ??
        organization.id,
      assignment,
      kpiCode,
      target,
      evaluationResult: rawResult,
    });

    return rawResult;
  }

  /**
   * OWN-033: Transactional KPIStatus persistence supporting BOTH `observationId = NULL`
   * (e.g., `NO_DATA` / `STALE` / `PROCESSING_ERROR` where no observation row is linked)
   * AND populated `observationId` (verified against `KPIAssignment`, `KPITarget`, `Organization`,
   * and `(periodType, periodStart, periodEnd)`).
   */
  public async upsertVerifiedKpiStatus(
    params: UpsertVerifiedKpiStatusParams
  ): Promise<KPIStatus> {
    const {
      assignmentId,
      targetId,
      observationId = null,
      periodStart,
      periodEnd,
      periodType = KpiPeriodType.MONTHLY,
      status,
      configVersion = 'v1.0.0',
      context,
    } = params;

    if (!context || !context.tenantId) {
      throw new TenantIsolationViolationError(
        'Execution context with tenantId is mandatory for KPIStatus persistence'
      );
    }

    const tenantId = context.tenantId;
    const organization = await this.prisma.organization.findUnique({
      where: { tenantId },
    });

    if (!organization) {
      throw new TenantIsolationViolationError(
        `Tenant "${tenantId}" not found or lacks an associated organization`
      );
    }

    let actorDomain: 'SYSTEM' | 'CUSTOMER';
    let systemActorKey: string | null;
    let resolvedActorUserId: string | null;

    if (this.isSystemExecutionContext(context)) {
      actorDomain = 'SYSTEM';
      systemActorKey = context.systemActorKey;
      resolvedActorUserId = null;
    } else {
      await this.validateCustomerContext(context, organization.id, 'ADMINISTER');
      actorDomain = 'CUSTOMER';
      systemActorKey = null;
      resolvedActorUserId = context.actorId;
    }

    return this.prisma.$transaction(async (tx: any) => {
      const assignmentRecord = await tx.kPIAssignment.findFirst({
        where: {
          id: assignmentId,
          organizationId: organization.id,
        },
        include: {
          kpiDefinitionByKpiDefinitionId: true,
          organizationUnitByTargetOrganizationUnitId: true,
          teamByTargetTeamId: true,
          userByTargetMemberUserId: true,
          userByTargetTeamLeaderUserId: true,
          kpiTargetByAssignmentId: true,
        },
      });

      if (!assignmentRecord) {
        throw new TenantIsolationViolationError(
          `Assignment "${assignmentId}" not found for tenant "${tenantId}"`
        );
      }

      if (
        !this.isSystemExecutionContext(context) &&
        !this.isAssignmentWithinScope(context, assignmentRecord)
      ) {
        throw new TenantIsolationViolationError(
          `Actor is not authorized to persist KPIStatus for assignment "${assignmentId}" within resolved scope`
        );
      }

      await this.ownershipValidator.validateAssignmentTargetShapeAndOwnership({
        assignment: assignmentRecord,
        expectedOrganizationId: organization.id,
        db: tx,
      });

      const attachedTarget = (assignmentRecord.kpiTargetByAssignmentId ?? []).find(
        (t: any) => t.id === targetId
      );
      const targetRecord =
        attachedTarget ??
        (typeof tx.kPITarget?.findFirst === 'function'
          ? await tx.kPITarget.findFirst({ where: { id: targetId } })
          : typeof tx.kPITarget?.findUnique === 'function'
            ? await tx.kPITarget.findUnique({ where: { id: targetId } })
            : null);

      if (!targetRecord) {
        throw new KpiOwnershipIntegrityError(
          'OWN-033',
          `KPITarget "${targetId}" not found or does not belong to KPIAssignment "${assignmentId}"`
        );
      }

      const existingStatus =
        typeof tx.kPIStatus?.findFirst === 'function'
          ? await tx.kPIStatus.findFirst({
              where: {
                assignmentId,
                periodType,
                periodStart,
                periodEnd,
              },
            })
          : null;

      await this.ownershipValidator.validateStatusMultiParentCoherence({
        statusCandidate: {
          assignmentId,
          observationId,
          targetId,
          periodType,
          periodStart,
          periodEnd,
          status,
          configVersion,
        },
        assignment: assignmentRecord,
        target: targetRecord,
        expectedOrganizationId: organization.id,
        existingStatus,
        db: tx,
      });

      const now = new Date();
      const statusRecord = await tx.kPIStatus.upsert({
        where: {
          assignmentId_periodType_periodStart_periodEnd: {
            assignmentId,
            periodType,
            periodStart,
            periodEnd,
          },
        },
        create: {
          id: randomUUID(),
          assignmentId,
          observationId,
          targetId,
          periodType,
          periodStart,
          periodEnd,
          status,
          configVersion,
          evaluatedAt: now,
        },
        update: {
          observationId,
          targetId,
          status,
          configVersion,
          evaluatedAt: now,
        },
      });

      await tx.auditEvent.create({
        data: {
          id: randomUUID(),
          actorDomain,
          systemActorKey,
          tenantId,
          organizationId: organization.id,
          actorUserId: resolvedActorUserId,
          action: 'KPI_STATUS_UPSERT',
          resourceType: 'KPIStatus',
          resourceId: statusRecord.id,
          outcome: 'SUCCESS',
          reason: null,
          correlationId: randomUUID(),
          metadata: {
            assignmentId,
            targetId,
            observationId,
            status,
            periodType,
            periodStart: periodStart.toISOString(),
            periodEnd: periodEnd.toISOString(),
            configVersion,
          },
          occurredAt: now,
        },
      });

      return {
        id: statusRecord.id,
        assignmentId: statusRecord.assignmentId,
        observationId: statusRecord.observationId ?? null,
        targetId: statusRecord.targetId,
        periodType: statusRecord.periodType as KpiPeriodType,
        periodStart: statusRecord.periodStart,
        periodEnd: statusRecord.periodEnd,
        status: statusRecord.status as KpiStatusCode,
        configVersion: statusRecord.configVersion,
        evaluatedAt: statusRecord.evaluatedAt,
      };
    });
  }

  /**
   * F-06: Evaluates all active KPI assignments for a given tenant and returns a structured
   * array detailing both succeeded and failed assignment evaluations.
   */
  public async evaluateTenantAssignments(
    params: EvaluateTenantParams
  ): Promise<TenantAssignmentEvaluationOutcome[]> {
    const {
      periodStart,
      periodEnd,
      periodType,
      configVersion,
      staleWindowDays,
      context,
    } = params;

    if (!context || !context.tenantId) {
      throw new TenantIsolationViolationError(
        'Execution context with tenantId is mandatory for tenant batch evaluation'
      );
    }

    const tenantId = context.tenantId;

    const organization = await this.prisma.organization.findUnique({
      where: { tenantId },
    });

    if (!organization) {
      throw new TenantIsolationViolationError(
        `Tenant "${tenantId}" not found or lacks an associated organization`
      );
    }

    if (!this.isSystemExecutionContext(context)) {
      await this.validateCustomerContext(context, organization.id, 'ADMINISTER');
    }

    const allAssignments = await this.prisma.kPIAssignment.findMany({
      where: {
        organizationId: organization.id,
        status: 'ACTIVE',
      },
    });
    const assignments = this.isSystemExecutionContext(context)
      ? allAssignments
      : allAssignments.filter((assignment: any) =>
          this.isAssignmentWithinScope(context, assignment)
        );

    const outcomes: TenantAssignmentEvaluationOutcome[] = [];
    for (const assignment of assignments) {
      try {
        const result = await this.evaluateAssignment({
          assignmentId: assignment.id,
          periodStart,
          periodEnd,
          periodType,
          configVersion,
          staleWindowDays,
          context,
        });
        outcomes.push({
          assignmentId: assignment.id,
          success: true,
          result,
        });
      } catch (err: any) {
        this.logger.error(
          `Failed evaluating assignment ${assignment.id} for tenant ${tenantId}: ${err.message}`
        );
        outcomes.push({
          assignmentId: assignment.id,
          success: false,
          error: err?.message ?? String(err),
        });
      }
    }

    return outcomes;
  }

  /**
   * F-06: Retrieves evaluation run audit logs for a tenant from authoritative database storage.
   */
  public async getEvaluationRuns(
    context: EvaluationExecutionContext,
    assignmentId?: string
  ): Promise<KPIEvaluationRun[]> {
    if (!context || !context.tenantId) {
      throw new TenantIsolationViolationError(
        'Execution context with tenantId is mandatory to query evaluation runs'
      );
    }
    let authorizedAssignmentIds: string[] | null = null;
    if (!this.isSystemExecutionContext(context)) {
      const organization = await this.prisma.organization.findUnique({
        where: { tenantId: context.tenantId },
      });
      if (!organization) {
        throw new TenantIsolationViolationError('Tenant has no associated organization');
      }
      await this.validateCustomerContext(context, organization.id, 'VIEW');

      const assignments = await this.prisma.kPIAssignment.findMany({
        where: {
          organizationId: organization.id,
          ...(assignmentId ? { id: assignmentId } : {}),
        },
      });
      authorizedAssignmentIds = (assignments ?? [])
        .filter((assignment: any) => this.isAssignmentWithinScope(context, assignment))
        .map((assignment: any) => assignment.id);

      if (assignmentId && !authorizedAssignmentIds.includes(assignmentId)) {
        throw new TenantIsolationViolationError(
          `Actor is not authorized to view KPI evaluation history for assignment "${assignmentId}"`
        );
      }
      if (authorizedAssignmentIds.length === 0) return [];
    }

    const where: any = {
      tenantId: context.tenantId,
      action: 'KPI_EVALUATION_RUN',
      resourceType: 'KPIAssignment',
    };
    if (assignmentId) {
      where.resourceId = assignmentId;
    } else if (authorizedAssignmentIds) {
      where.resourceId = { in: authorizedAssignmentIds };
    }
    const events = await this.prisma.auditEvent.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
    });
    return (events ?? []).map((e: any) => ({
      id: e.correlationId ?? e.id,
      tenantId: e.tenantId,
      organizationId: e.organizationId,
      assignmentId: e.resourceId,
      targetId: e.metadata?.targetId ?? '',
      definitionVersionId: e.metadata?.definitionVersionId ?? '',
      formulaUsed: e.metadata?.formulaUsed ?? '',
      evaluatedValue: e.metadata?.evaluatedValue ?? null,
      statusOutcome: e.metadata?.statusCode ?? e.outcome,
      durationMs: e.metadata?.durationMs ?? 0,
      timestamp: e.occurredAt,
      metadata: e.metadata,
    }));
  }
}
