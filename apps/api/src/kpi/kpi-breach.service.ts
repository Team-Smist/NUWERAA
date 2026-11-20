import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  KpiStatusCode,
  KPITarget,
  KPIObservation,
  KPIBreach,
  BreachLifecycleResult,
} from './kpi.types';

@Injectable()
export class KpiBreachService {
  private readonly logger = new Logger(KpiBreachService.name);

  constructor(private readonly prisma: PrismaService) {}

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
   * Manages the persistence and idempotent lifecycle of KPI breaches:
   * - Creates new breach records when a threshold is breached.
   * - Updates existing ongoing breaches to prevent duplicate notifications/records.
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
  }): Promise<BreachLifecycleResult> {
    const {
      target,
      observation,
      status,
      calculatedValue,
      configVersion = 'v1.0.0',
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

    // Check for an ongoing unresolved breach for this target
    const existingBreach = await this.prisma.kPIBreach.findFirst({
      where: {
        targetId: target.id,
      },
      orderBy: {
        detectedAt: 'desc',
      },
    });

    if (existingBreach) {
      // Idempotency: An ongoing breach already exists for this target.
      // Update the breach with latest observation and severity rather than inserting duplicate rows.
      const updatedBreach = await this.prisma.kPIBreach.update({
        where: {
          id: existingBreach.id,
        },
        data: {
          observationId: observation.id,
          breachType,
          detectedAt: new Date(),
          configVersion,
        },
      });

      this.logger.log(
        `Updated ongoing breach ${existingBreach.id} for target ${target.id} with status ${breachType}`
      );

      return {
        breach: {
          id: updatedBreach.id,
          observationId: updatedBreach.observationId,
          targetId: updatedBreach.targetId,
          breachType: updatedBreach.breachType,
          detectedAt: updatedBreach.detectedAt,
          configVersion: updatedBreach.configVersion,
        },
        action: 'UPDATED',
        isDuplicatePrevented: true,
        reason: `Ongoing breach updated to ${breachType} (duplicate avoided)`,
      };
    }

    // No existing breach: create a new one
    const newBreachId = randomUUID();
    const createdBreach = await this.prisma.kPIBreach.create({
      data: {
        id: newBreachId,
        observationId: observation.id,
        targetId: target.id,
        breachType,
        detectedAt: new Date(),
        configVersion,
      },
    });

    this.logger.log(
      `Created new ${breachType} breach ${createdBreach.id} for target ${target.id}`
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
      reason: `New ${breachType} breach registered`,
    };
  }
}
