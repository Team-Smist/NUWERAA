import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { KpiEngineService } from './kpi-engine.service';
import { KpiBreachService } from './kpi-breach.service';
import {
  KpiPeriodType,
  KpiCalculationOutcome,
  KpiStatusCode,
  KPIObservationInput,
  KPIObservation,
  KPIStatus,
  KPIAssignment,
  KPITarget,
  KPIDefinitionVersion,
  KPIFormulaVariable,
  KPIEvaluationRun,
  KPIEvaluationRunResult,
  TenantIsolationViolationError,
  TargetNotFoundError,
  ProcessingError,
  ThresholdMode,
} from './kpi.types';

export interface EvaluateAssignmentParams {
  tenantId: string;
  assignmentId: string;
  periodStart: Date;
  periodEnd: Date;
  periodType?: KpiPeriodType;
  observations?: KPIObservationInput[];
  configVersion?: string;
  actorUserId?: string;
  staleWindowDays?: number;
}

export interface EvaluateTenantParams {
  tenantId: string;
  periodStart: Date;
  periodEnd: Date;
  periodType?: KpiPeriodType;
  configVersion?: string;
  actorUserId?: string;
  staleWindowDays?: number;
}

@Injectable()
export class KpiEvaluationLifecycleService {
  private readonly logger = new Logger(KpiEvaluationLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: KpiEngineService,
    private readonly breachService: KpiBreachService
  ) {}

  /**
   * Evaluates a single KPI assignment strictly scoped to the requesting tenant.
   * Performs the complete lifecycle:
   * 1. Multi-tenant isolation verification and user actor validation (F-07).
   * 2. Effective target and formula definition resolution (F-05).
   * 3. Deterministic formula calculation with period filtering (F-04).
   * 4. Atomic transactional persistence of Observation, Status, Breach, and AuditEvent (F-06).
   */
  public async evaluateAssignment(
    params: EvaluateAssignmentParams
  ): Promise<KPIEvaluationRunResult> {
    const startTime = Date.now();
    const {
      tenantId,
      assignmentId,
      periodStart,
      periodEnd,
      periodType = KpiPeriodType.MONTHLY,
      configVersion = 'v1.0.0',
      actorUserId,
      staleWindowDays,
    } = params;

    // 1. Multi-Tenant Scoping: Resolve Organization by Tenant ID
    const organization = await this.prisma.organization.findUnique({
      where: { tenantId },
    });

    if (!organization) {
      throw new TenantIsolationViolationError(
        `Tenant "${tenantId}" not found or lacks an associated organization`
      );
    }

    // F-07: Audit Actor Identity Validation
    let actorDomain: 'SYSTEM' | 'CUSTOMER' = 'SYSTEM';
    let systemActorKey: string | null = 'kpi-engine-evaluation-lifecycle';
    let resolvedActorUserId: string | null = null;

    if (actorUserId) {
      // User-triggered evaluation: validate that the actor belongs to the target organizationId
      const actorUser = await this.prisma.user.findFirst({
        where: {
          id: actorUserId,
          organizationId: organization.id,
        },
      });

      if (!actorUser) {
        throw new TenantIsolationViolationError(
          `Actor user "${actorUserId}" not found in organization "${organization.id}" for tenant "${tenantId}"`
        );
      }

      actorDomain = 'CUSTOMER';
      systemActorKey = null;
      resolvedActorUserId = actorUserId;
    }

    // 2. Fetch KPIAssignment verifying organization ownership
    const assignmentRecord = await this.prisma.kPIAssignment.findFirst({
      where: {
        id: assignmentId,
        organizationId: organization.id,
      },
      include: {
        kpiDefinitionByKpiDefinitionId: true,
        kpiTargetByAssignmentId: true,
      },
    });

    if (!assignmentRecord) {
      throw new TenantIsolationViolationError(
        `Assignment "${assignmentId}" not found for tenant "${tenantId}"`
      );
    }

    const pStart = periodStart.getTime();
    const pEnd = periodEnd.getTime();

    // F-05: Resolve active and effective KPIDefinitionVersion and Formula Variables
    const definitionVersions = this.prisma.kPIDefinitionVersion.findMany
      ? await this.prisma.kPIDefinitionVersion.findMany({
          where: {
            kpiDefinitionId: assignmentRecord.kpiDefinitionId,
            status: 'ACTIVE',
          },
          include: {
            kpiFormulaVariableByDefinitionVersionId: true,
          },
        })
      : [
          await this.prisma.kPIDefinitionVersion.findFirst({
            where: {
              kpiDefinitionId: assignmentRecord.kpiDefinitionId,
              status: 'ACTIVE',
            },
            include: {
              kpiFormulaVariableByDefinitionVersionId: true,
            },
          }),
        ].filter(Boolean);

    const matchingVersions = (definitionVersions || []).filter((v: any) => {
      const effFrom = new Date(v.effectiveFrom).getTime();
      const effTo = v.effectiveTo ? new Date(v.effectiveTo).getTime() : null;
      return effFrom <= pEnd && (effTo === null || effTo >= pStart);
    });

    if (matchingVersions.length === 0) {
      throw new ProcessingError(
        `No active and effective KPIDefinitionVersion found for KPI Definition "${assignmentRecord.kpiDefinitionId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    if (matchingVersions.length > 1) {
      throw new ProcessingError(
        `Ambiguous definition version configuration: found ${matchingVersions.length} overlapping active KPIDefinitionVersions for KPI Definition "${assignmentRecord.kpiDefinitionId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    const definitionVersionRecord = matchingVersions[0];

    // F-05: Resolve explicit effective-dated KPITarget (validate date ranges & reject multiple overlapping)
    const targets = assignmentRecord.kpiTargetByAssignmentId ?? [];
    const matchingTargets = targets.filter((t: any) => {
      const effFrom = new Date(t.effectiveFrom).getTime();
      const effTo = t.effectiveTo ? new Date(t.effectiveTo).getTime() : null;
      return effFrom <= pEnd && (effTo === null || effTo >= pStart);
    });

    if (matchingTargets.length === 0) {
      throw new TargetNotFoundError(
        `No effective KPITarget found for assignment "${assignmentId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    if (matchingTargets.length > 1) {
      throw new ProcessingError(
        `Ambiguous target configuration: found ${matchingTargets.length} overlapping valid KPITargets for assignment "${assignmentId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

    const effectiveTargetRecord = matchingTargets[0];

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

    // Observations input: provided or empty
    const observations = params.observations ?? [];

    // 5. Execute Deterministic Evaluation Engine
    const evalResponse = this.engine.evaluate({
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

    const durationMs = Date.now() - startTime;
    const observationId = evalResponse.observation.id;
    const runId = randomUUID();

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
        breachAction: evalResponse.breach ? 'CREATED' : 'NONE',
        reason: evalResponse.reason,
      },
    };

    // F-06: Atomic Transaction: Wrap KPIObservation creation, KPIStatus upsert,
    // KPIBreach creation, and AuditEvent creation inside a single Prisma $transaction block.
    // Do NOT swallow breach or audit persistence errors—if any database operation in the workflow fails,
    // the entire transaction must roll back and bubble up as an observable failure.
    const { persistedObservation, persistedStatus, breachResult } =
      await this.prisma.$transaction(async (tx: any) => {
        // A. Persist KPIObservation
        const observationRecord = await tx.kPIObservation.create({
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

        // C. Handle Target Breach Lifecycle (F-02: immutable breach creation, F-06: inside transaction, not swallowed)
        const breachRes = await this.breachService.handleBreachLifecycle({
          tenantId,
          assignmentId: assignment.id,
          target,
          observation: observationData,
          status: evalResponse.statusCode,
          calculatedValue: evalResponse.calculatedValue,
          configVersion,
          tx,
        });

        // D. Audit Logging into AuditEvent table (F-06 & F-07: inside transaction, not swallowed)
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
              statusCode: evalResponse.statusCode,
              breachAction: breachRes.action,
              actorDomain,
            },
            occurredAt: new Date(),
          },
        });

        return {
          persistedObservation: observationData,
          persistedStatus: statusData,
          breachResult: breachRes,
        };
      });

    return {
      evaluationRun,
      observation: persistedObservation,
      status: persistedStatus,
      breachResult,
      calculatedValue: evalResponse.calculatedValue,
      outcome: evalResponse.outcome,
      statusCode: evalResponse.statusCode,
    };
  }

  /**
   * Evaluates all active KPI assignments for a given tenant.
   */
  public async evaluateTenantAssignments(
    params: EvaluateTenantParams
  ): Promise<KPIEvaluationRunResult[]> {
    const { tenantId, periodStart, periodEnd, periodType, configVersion, actorUserId } = params;

    const organization = await this.prisma.organization.findUnique({
      where: { tenantId },
    });

    if (!organization) {
      throw new TenantIsolationViolationError(
        `Tenant "${tenantId}" not found or lacks an associated organization`
      );
    }

    const assignments = await this.prisma.kPIAssignment.findMany({
      where: {
        organizationId: organization.id,
        status: 'ACTIVE',
      },
    });

    const results: KPIEvaluationRunResult[] = [];
    for (const assignment of assignments) {
      try {
        const result = await this.evaluateAssignment({
          tenantId,
          assignmentId: assignment.id,
          periodStart,
          periodEnd,
          periodType,
          configVersion,
          actorUserId,
        });
        results.push(result);
      } catch (err: any) {
        this.logger.error(
          `Failed evaluating assignment ${assignment.id} for tenant ${tenantId}: ${err.message}`
        );
      }
    }

    return results;
  }

  /**
   * F-06: Retrieves evaluation run audit logs for a tenant from authoritative database storage.
   */
  public async getEvaluationRuns(
    tenantId: string,
    assignmentId?: string
  ): Promise<KPIEvaluationRun[]> {
    const where: any = {
      tenantId,
      action: 'KPI_EVALUATION_RUN',
      resourceType: 'KPIAssignment',
    };
    if (assignmentId) {
      where.resourceId = assignmentId;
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
