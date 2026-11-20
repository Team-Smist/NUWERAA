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
  BreachLifecycleResult,
  TenantIsolationViolationError,
  TargetNotFoundError,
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

  // In-memory evaluation run history for fast querying/audit
  private readonly evaluationRuns: KPIEvaluationRun[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: KpiEngineService,
    private readonly breachService: KpiBreachService
  ) {}

  /**
   * Evaluates a single KPI assignment strictly scoped to the requesting tenant.
   * Performs the complete lifecycle:
   * 1. Multi-tenant isolation verification.
   * 2. Effective target and formula definition resolution.
   * 3. Deterministic formula calculation.
   * 4. Persistence of KPIObservation and KPIStatus.
   * 5. Breach detection and idempotent lifecycle management.
   * 6. Audit logging into KPIEvaluationRun and AuditEvent.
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

    // 3. Resolve active KPIDefinitionVersion and Formula Variables
    const definitionVersionRecord = await this.prisma.kPIDefinitionVersion.findFirst({
      where: {
        kpiDefinitionId: assignmentRecord.kpiDefinitionId,
        status: 'ACTIVE',
      },
      orderBy: {
        versionNo: 'desc',
      },
      include: {
        kpiFormulaVariableByDefinitionVersionId: true,
      },
    });

    if (!definitionVersionRecord) {
      throw new Error(
        `No active KPIDefinitionVersion found for KPI Definition "${assignmentRecord.kpiDefinitionId}"`
      );
    }

    // 4. Resolve explicit effective-dated KPITarget (no target inheritance permitted)
    const targets = assignmentRecord.kpiTargetByAssignmentId ?? [];
    const effectiveTargetRecord = targets.find((t) => {
      const effFrom = new Date(t.effectiveFrom).getTime();
      const effTo = t.effectiveTo ? new Date(t.effectiveTo).getTime() : null;
      const pStart = periodStart.getTime();
      const pEnd = periodEnd.getTime();

      const isAfterStart = effFrom <= pEnd;
      const isBeforeEnd = effTo === null || effTo >= pStart;
      return isAfterStart && isBeforeEnd;
    });

    if (!effectiveTargetRecord) {
      throw new TargetNotFoundError(
        `No effective KPITarget found for assignment "${assignmentId}" in period [${periodStart.toISOString()} - ${periodEnd.toISOString()}]`
      );
    }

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
    ).map((fv) => ({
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

    // 6. Persist KPIObservation
    const observationId = evalResponse.observation.id;
    const observationRecord = await this.prisma.kPIObservation.create({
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

    const persistedObservation: KPIObservation = {
      id: observationRecord.id,
      assignmentId: observationRecord.assignmentId,
      definitionVersionId: observationRecord.definitionVersionId,
      targetId: observationRecord.targetId,
      periodType: observationRecord.periodType as KpiPeriodType,
      periodStart: observationRecord.periodStart,
      periodEnd: observationRecord.periodEnd,
      value: observationRecord.value !== null ? Number(observationRecord.value) : null,
      calculationOutcome: observationRecord.calculationOutcome as KpiCalculationOutcome,
      dataFreshness: observationRecord.dataFreshness,
      calculatedAt: observationRecord.calculatedAt,
      configVersion: observationRecord.configVersion,
    };

    // 7. Persist KPIStatus (Upsert per assignment & period unique constraint)
    const statusRecord = await this.prisma.kPIStatus.upsert({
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

    const persistedStatus: KPIStatus = {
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

    // 8. Handle Target Breach Lifecycle (idempotent, no breaches on missing/stale data)
    let breachResult: BreachLifecycleResult;
    try {
      breachResult = await this.breachService.handleBreachLifecycle({
        tenantId,
        assignmentId: assignment.id,
        target,
        observation: persistedObservation,
        status: evalResponse.statusCode,
        calculatedValue: evalResponse.calculatedValue,
        configVersion,
      });
    } catch (breachErr: any) {
      this.logger.error(`Breach handling failed: ${breachErr.message}`);
      breachResult = {
        breach: null,
        action: 'NONE',
        isDuplicatePrevented: false,
        reason: `Breach handling error: ${breachErr.message}`,
      };
    }

    // 9. Audit Logging (KPIEvaluationRun & AuditEvent)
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
        breachAction: breachResult.action,
        reason: evalResponse.reason,
      },
    };

    this.evaluationRuns.push(evaluationRun);

    // Persist to Prisma AuditEvent table
    try {
      await this.prisma.auditEvent.create({
        data: {
          id: randomUUID(),
          actorDomain: 'SYSTEM',
          systemActorKey: 'kpi-engine-evaluation-lifecycle',
          tenantId,
          organizationId: organization.id,
          actorUserId: actorUserId ?? null,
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
            breachAction: breachResult.action,
          },
          occurredAt: new Date(),
        },
      });
    } catch (auditErr: any) {
      this.logger.warn(`Failed to persist audit event: ${auditErr.message}`);
    }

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
   * Retrieves evaluation run audit logs for a tenant.
   */
  public getEvaluationRuns(tenantId: string, assignmentId?: string): KPIEvaluationRun[] {
    return this.evaluationRuns.filter((run) => {
      const matchesTenant = run.tenantId === tenantId;
      const matchesAssignment = assignmentId ? run.assignmentId === assignmentId : true;
      return matchesTenant && matchesAssignment;
    });
  }

  /**
   * Resets in-memory evaluation runs cache.
   */
  public resetEvaluationRuns(): void {
    this.evaluationRuns.length = 0;
  }
}
