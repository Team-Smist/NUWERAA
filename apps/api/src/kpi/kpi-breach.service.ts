import { Injectable, Logger, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { KpiOwnershipValidator } from './kpi-ownership.validator';
import {
  KpiStatusCode,
  KPITarget,
  KPIObservation,
  BreachLifecycleResult,
} from './kpi.types';

@Injectable()
export class KpiBreachService {
  private readonly logger = new Logger(KpiBreachService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly ownershipValidator: KpiOwnershipValidator = new KpiOwnershipValidator()
  ) {}

  /**
   * Deterministically identifies whether a status represents a threshold breach.
   * Invariant: NO_DATA, STALE, and PROCESSING_ERROR never constitute breaches.
   */
  public detectBreach(params: {
    status: KpiStatusCode;
    target: KPITarget;
    calculatedValue: number | null;
  }): {
    isBreached: boolean;
    breachType: 'WARNING' | 'CRITICAL' | null;
    reason?: string;
  } {
    const { status } = params;

    if (status === KpiStatusCode.WARNING) {
      return {
        isBreached: true,
        breachType: 'WARNING',
        reason: 'Value breached warning threshold',
      };
    }

    if (status === KpiStatusCode.CRITICAL) {
      return {
        isBreached: true,
        breachType: 'CRITICAL',
        reason: 'Value breached critical threshold',
      };
    }

    return {
      isBreached: false,
      breachType: null,
      reason: `No breach for status ${status}`,
    };
  }

  /**
   * Manages the persistence of immutable KPI breaches:
   * - Every detected breach MUST create an immutable, distinct new KPIBreach record.
   * - DO NOT call .update() or .upsert() on existing KPIBreach records.
   * - State tracking (acknowledgement, escalation, resolution) belongs strictly to canonical Alert entity.
   * - Prevents breaches on missing (NO_DATA) or stale (STALE) data.
   */
  public async handleBreachLifecycle(params: {
    tenantId: string;
    assignmentId: string;
    target: KPITarget;
    observation: KPIObservation;
    status: KpiStatusCode;
    calculatedValue: number | null;
    configVersion?: string;
    /** Optional explicit breach targetId override (defaults to target.id); validated against observation.targetId under NWR-OWN-019. */
    breachTargetId?: string;
    expectedOrganizationId?: string;
    tx?: any;
  }): Promise<BreachLifecycleResult> {
    const {
      target,
      observation,
      status,
      calculatedValue,
      configVersion = 'v1.0.0',
      tx,
    } = params;

    // Safety Invariant: missing or stale data MUST NOT trigger or persist breaches
    if (
      status === KpiStatusCode.NO_DATA ||
      status === KpiStatusCode.STALE ||
      status === KpiStatusCode.ON_TRACK ||
      calculatedValue === null
    ) {
      return {
        breach: null,
        action: 'NONE',
        isDuplicatePrevented: false,
        reason: `No breach created for non-breach status: ${status}`,
      };
    }

    const breachDetection = this.detectBreach({
      status,
      target,
      calculatedValue,
    });

    if (!breachDetection.isBreached || !breachDetection.breachType) {
      return {
        breach: null,
        action: 'NONE',
        isDuplicatePrevented: false,
        reason: 'Target is within acceptable bounds',
      };
    }

    const breachType = breachDetection.breachType;
    const breachTargetId = params.breachTargetId ?? target.id;

    // NWR-OWN-019: Enforce KPIBreach.targetId === KPIObservation.targetId equality before any read/create
    this.ownershipValidator.validateBreachTargetCoherence({
      breachTargetId,
      target,
      observation,
      assignmentId: params.assignmentId,
      expectedOrganizationId: params.expectedOrganizationId,
    });

    // F-02 & Issue #46: Every distinct breach creates an immutable KPIBreach record.
    // On idempotent replay of the exact same (observationId, targetId, breachType), preserve
    // the existing immutable KPIBreach without creating a duplicate or calling .update()/.upsert().
    const db = tx ?? this.prisma;
    const existingBreach = db.kPIBreach?.findFirst
      ? await db.kPIBreach.findFirst({
          where: {
            observationId: observation.id,
            targetId: breachTargetId,
            breachType,
          },
        })
      : null;

    if (existingBreach) {
      this.ownershipValidator.validateBreachTargetCoherence({
        breachTargetId,
        target,
        observation,
        assignmentId: params.assignmentId,
        expectedOrganizationId: params.expectedOrganizationId,
        existingBreach,
      });
      return {
        breach: {
          id: existingBreach.id,
          observationId: existingBreach.observationId,
          targetId: existingBreach.targetId,
          breachType: existingBreach.breachType,
          detectedAt: existingBreach.detectedAt,
          configVersion: existingBreach.configVersion,
        },
        action: 'NONE',
        isDuplicatePrevented: true,
        reason: `Idempotent replay: existing immutable ${breachType} breach preserved without duplication`,
      };
    }

    const newBreachId = randomUUID();
    const createdBreach = await db.kPIBreach.create({
      data: {
        id: newBreachId,
        observationId: observation.id,
        targetId: breachTargetId,
        breachType,
        detectedAt: new Date(),
        configVersion,
      },
    });

    this.logger.log(
      `Created immutable ${breachType} breach ${createdBreach.id} for target ${target.id}`
    );

    return {
      breach: {
        id: createdBreach.id,
        observationId: createdBreach.observationId,
        targetId: createdBreach.targetId,
        breachType: createdBreach.breachType,
        detectedAt: createdBreach.detectedAt,
        configVersion: createdBreach.configVersion,
      },
      action: 'CREATED',
      isDuplicatePrevented: false,
      reason: `New immutable ${breachType} breach registered`,
    };
  }
}
