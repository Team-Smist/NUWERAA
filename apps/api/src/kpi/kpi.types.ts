import type { KpiBreachDetectedFact } from '@nuweraa/shared';

/**
 * KPI Domain Models and Evaluation Types
 * Aligned with schema.prisma
 */

export enum KpiAggregation {
  SUM = 'SUM',
  AVG = 'AVG',
  MIN = 'MIN',
  MAX = 'MAX',
  COUNT = 'COUNT',
}

export enum KpiCalculationOutcome {
  SUCCESS = 'SUCCESS',
  NO_DATA = 'NO_DATA',
  STALE = 'STALE',
  PROCESSING_ERROR = 'PROCESSING_ERROR',
}

export enum KpiStatusCode {
  ON_TRACK = 'ON_TRACK',
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
  NO_DATA = 'NO_DATA',
  STALE = 'STALE',
}

export enum KpiPeriodType {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
}

export enum KpiTargetType {
  ORGANIZATION = 'ORGANIZATION',
  ORG_UNIT = 'ORG_UNIT',
  TEAM = 'TEAM',
  MEMBER = 'MEMBER',
  TEAM_LEADER = 'TEAM_LEADER',
}

export enum ThresholdMode {
  ABSOLUTE = 'ABSOLUTE',
  PERCENTAGE = 'PERCENTAGE',
}

export type TargetDirection = 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER' | 'UP' | 'DOWN';

export interface KPIDefinition {
  id: string;
  organizationId: string;
  createdByUserId: string;
  code: string;
  name: string;
  businessDefinition: string;
  unit: string;
  status: string;
  createdAt: Date;
}

export interface KPIDefinitionVersion {
  id: string;
  kpiDefinitionId: string;
  versionNo: number;
  formulaDsl: string;
  aggregation: KpiAggregation;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
  status: string;
}

export interface KPIFormulaVariable {
  id: string;
  definitionVersionId: string;
  semanticVariableId: string;
  variableAlias: string;
  isRequired: boolean;
}

export interface KPIAssignment {
  id: string;
  organizationId: string;
  kpiDefinitionId: string;
  targetOrganizationUnitId?: string | null;
  targetTeamId?: string | null;
  targetMemberUserId?: string | null;
  targetTeamLeaderUserId?: string | null;
  targetType: KpiTargetType;
  createdByUserId: string;
  status: string;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
}

export interface KPITarget {
  id: string;
  assignmentId: string;
  versionNo: number;
  targetValue: number;
  thresholdMode: ThresholdMode;
  comparisonOperator: string; // '>=', '>', '<=', '<', '=='
  direction: string; // 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER' | 'UP' | 'DOWN'
  warningThreshold: number;
  criticalThreshold: number;
  inclusive: boolean;
  thresholdUnit: string;
  effectiveFrom: Date;
  effectiveTo?: Date | null;
}

export interface KPIObservationInput {
  variableAlias: string;
  value: number;
  recordedAt: Date;
}

export interface KPIObservation {
  id: string;
  assignmentId: string;
  definitionVersionId: string;
  targetId: string;
  periodType: KpiPeriodType;
  periodStart: Date;
  periodEnd: Date;
  value: number | null;
  calculationOutcome: KpiCalculationOutcome;
  dataFreshness: string;
  calculatedAt?: Date | null;
  configVersion: string;
}

export interface KPIStatus {
  id: string;
  assignmentId: string;
  observationId?: string | null;
  targetId: string;
  periodType: KpiPeriodType;
  periodStart: Date;
  periodEnd: Date;
  status: KpiStatusCode;
  configVersion: string;
  evaluatedAt: Date;
}

export interface KPIBreach {
  id: string;
  observationId: string;
  targetId: string;
  breachType: string; // 'WARNING' | 'CRITICAL' | 'TARGET_BREACH'
  detectedAt: Date;
  configVersion: string;
}

export interface KPIEvaluationRequest {
  assignment: KPIAssignment;
  target: KPITarget;
  definitionVersion: KPIDefinitionVersion;
  formulaVariables?: KPIFormulaVariable[];
  observations: KPIObservationInput[];
  evaluationTime?: Date;
  periodStart: Date;
  periodEnd: Date;
  periodType: KpiPeriodType;
  configVersion?: string;
  staleWindowDays?: number;
}

export interface KPIEvaluationResponse {
  observation: KPIObservation;
  status: KPIStatus;
  breach: KPIBreach | null;
  calculatedValue: number | null;
  outcome: KpiCalculationOutcome;
  statusCode: KpiStatusCode;
  reason?: string;
}

export interface KPIEvaluationRun {
  id: string;
  tenantId: string;
  organizationId: string;
  assignmentId: string;
  targetId: string;
  definitionVersionId: string;
  formulaUsed: string;
  evaluatedValue: number | null;
  statusOutcome: string;
  durationMs: number;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface BreachLifecycleResult {
  breach: KPIBreach | null;
  action: 'CREATED' | 'UPDATED' | 'RESOLVED' | 'NONE';
  isDuplicatePrevented: boolean;
  reason?: string;
}

export interface KPIEvaluationRunResult {
  evaluationRun: KPIEvaluationRun;
  observation: KPIObservation;
  status: KPIStatus;
  breachResult: BreachLifecycleResult;
  breachDetectedFact?: KpiBreachDetectedFact | null;
  isIdempotentReplay?: boolean;
  calculatedValue: number | null;
  outcome: KpiCalculationOutcome;
  statusCode: KpiStatusCode;
}

export interface TenantAssignmentEvaluationOutcome {
  assignmentId: string;
  success: boolean;
  result?: KPIEvaluationRunResult;
  error?: string;
}

export type KpiOwnershipRuleId =
  | 'NWR-OWN-017'
  | 'OWN-030'
  | 'NWR-OWN-018'
  | 'OWN-032'
  | 'OWN-033'
  | 'NWR-OWN-019';

export class TenantIsolationViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantIsolationViolationError';
  }
}

export class KpiOwnershipIntegrityError extends TenantIsolationViolationError {
  public readonly ruleId: KpiOwnershipRuleId;

  constructor(ruleId: KpiOwnershipRuleId, message: string) {
    const formatted = message.startsWith(`[${ruleId}]`)
      ? message
      : `[${ruleId}] ${message}`;
    super(formatted);
    this.name = 'KpiOwnershipIntegrityError';
    this.ruleId = ruleId;
  }
}

export class ProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProcessingError';
  }
}

export class TargetNotFoundError extends ProcessingError {
  constructor(message: string) {
    super(message);
    this.name = 'TargetNotFoundError';
  }
}

