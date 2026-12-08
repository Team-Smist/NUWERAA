/**
 * Shared Platform Operations, Worker/Scheduler, and Fail-Closed Health/Readiness Contracts (`D-09`).
 */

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
