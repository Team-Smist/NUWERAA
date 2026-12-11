/**
 * Shared Platform Operations, Worker/Scheduler, and Fail-Closed Health/Readiness Contracts (`D-09`, `D-034`, `D-049`).
 */
import type { AiCapabilityType } from "../ai";
import type { PlatformRole } from "../auth";

export const DEPENDENCY_HEALTH_STATES = [
  "up",
  "down",
  "degraded",
  "not_integrated",
] as const;
export type DependencyHealthState = (typeof DEPENDENCY_HEALTH_STATES)[number];

export interface HealthLivenessResponseDto {
  readonly status: "ok";
  readonly service: string;
  readonly version?: string;
  readonly checkedAt?: string;
}

export interface HealthReadinessChecksDto {
  readonly database: DependencyHealthState;
  readonly worker: DependencyHealthState;
  readonly scheduler?: DependencyHealthState;
}

export interface HealthReadinessResponseDto {
  readonly status: "ready" | "not_ready" | "degraded";
  readonly checks: HealthReadinessChecksDto;
  readonly checkedAt?: string;
  readonly reason?: string;
}

/**
 * `D-09` Fail-closed readiness evaluator:
 * Readiness reports `"ready"` ONLY when database and worker (and scheduler, if checked) are `"up"`.
 * Unintegrated (`"not_integrated"`), `"down"`, or `"degraded"` core dependencies fail closed to `"not_ready"`.
 */
export function evaluateReadinessStatus(
  checks: HealthReadinessChecksDto,
): "ready" | "not_ready" {
  const dbReady = checks.database === "up";
  const workerReady = checks.worker === "up";
  const schedulerReady = checks.scheduler === undefined || checks.scheduler === "up";
  return dbReady && workerReady && schedulerReady ? "ready" : "not_ready";
}

/* -------------------------------------------------------------------------- */
/* Worker / Scheduler Runtime & Allowlisted Operational Actions (`D-09`)      */
/* -------------------------------------------------------------------------- */

export interface WorkerRuntimeSnapshotDto {
  readonly workerRunning: boolean;
  readonly schedulerRunning: boolean;
  readonly workerState: DependencyHealthState;
  readonly schedulerState: DependencyHealthState;
  readonly lastWorkerHeartbeatAt: string | null;
  readonly lastSchedulerTickAt: string | null;
  readonly workerHeartbeatAgeMs: number | null;
  readonly schedulerTickAgeMs: number | null;
  readonly heartbeatStaleThresholdMs: number;
  readonly registeredJobs: number;
  readonly pendingQueueDepth: number;
  readonly processedTaskCount: number;
  readonly failedTaskCount: number;
  readonly schedulerTickCount: number;
}

export interface ScheduledJobStatusDto {
  readonly id: string;
  readonly name: string;
  readonly intervalMs: number;
  readonly lastRunAt: string | null;
  readonly lastError: string | null;
  readonly inFlight: boolean;
}

export const PLATFORM_OPERATIONAL_ACTIONS = [
  "TRIGGER_WORKER_TICK",
  "TRIGGER_SCHEDULER_TICK",
  "RESTART_WORKER",
  "RESTART_SCHEDULER",
] as const;
export type PlatformOperationalAction =
  (typeof PLATFORM_OPERATIONAL_ACTIONS)[number];

export const PLATFORM_ROLE_OPERATIONAL_ACTION_ALLOWLIST: Readonly<
  Record<PlatformRole, readonly PlatformOperationalAction[]>
> = {
  PLATFORM_SUPER_ADMIN: PLATFORM_OPERATIONAL_ACTIONS,
  OPERATIONS_AGENT: PLATFORM_OPERATIONAL_ACTIONS,
  SUPPORT_AGENT: [],
};

export function isAllowlistedPlatformOperationalAction(
  value: unknown,
): value is PlatformOperationalAction {
  return (
    typeof value === "string" &&
    (PLATFORM_OPERATIONAL_ACTIONS as readonly string[]).includes(value)
  );
}

export function isPlatformOperationalActionAllowed(
  role: PlatformRole,
  action: PlatformOperationalAction,
): boolean {
  const allowed = PLATFORM_ROLE_OPERATIONAL_ACTION_ALLOWLIST[role] ?? [];
  return allowed.includes(action);
}

export interface AdvisoryAiStatusDto {
  readonly configured: boolean;
  readonly providerName: string;
  readonly model: string;
  readonly timeoutMs: number;
  readonly advisoryOnly: true;
  readonly fallbackMode: "DETERMINISTIC_FALLBACK";
  readonly capabilities: readonly AiCapabilityType[];
}

export interface PlatformRuntimeOverviewDto {
  readonly checkedAt: string;
  readonly readiness: HealthReadinessResponseDto & {
    readonly service: "nuweraa-api";
    readonly failureReasons: readonly string[];
  };
  readonly workerRuntime: WorkerRuntimeSnapshotDto;
  readonly scheduledJobs: readonly ScheduledJobStatusDto[];
  readonly aiAdvisory: AdvisoryAiStatusDto;
}

export interface PlatformOperationalActionRequestDto {
  readonly action: PlatformOperationalAction;
  readonly reason: string;
}

export interface PlatformOperationalActionResponseDto {
  readonly executed: true;
  readonly action: PlatformOperationalAction;
  readonly executedAt: string;
  readonly executedByOperatorId: string;
  readonly executedByRole: PlatformRole;
  readonly auditRecorded: true;
  readonly workerRuntime: WorkerRuntimeSnapshotDto;
}
