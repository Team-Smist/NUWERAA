import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import {
  DependencyHealthState,
  evaluateReadinessStatus,
  HealthLivenessResponseDto,
  HealthReadinessChecksDto,
  HealthReadinessResponseDto,
  redactSensitiveString,
} from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";
import { WorkerRuntimeService } from "../worker/worker-runtime.service";

export const HEALTH_CHECK_OPTIONS = "NUWERAA_HEALTH_CHECK_OPTIONS" as const;

export interface HealthCheckOptions {
  readonly dbTimeoutMs?: number;
}

export interface RuntimeReadinessResponseDto extends HealthReadinessResponseDto {
  readonly service: "nuweraa-api";
  readonly checkedAt: string;
  readonly failureReasons: readonly string[];
}

type PrismaProbeCandidate = {
  isDatabaseReady?: () => Promise<boolean>;
  $queryRaw?: (
    strings: TemplateStringsArray,
    ...values: readonly unknown[]
  ) => Promise<unknown>;
};

class DatabaseProbeTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Database readiness probe timed out after ${timeoutMs}ms`);
    this.name = "DatabaseProbeTimeoutError";
  }
}

/**
 * Scrubs any URI credentials, raw connection strings (`scheme://...`), Bearer/Basic tokens,
 * and query-string secrets before writing operational diagnostic logs (`DEMO_01` §8, `D-055`).
 */
export function sanitizeDiagnosticLogMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSensitiveString(raw).replace(
    /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s"'<>]+/g,
    "[REDACTED_URI]",
  );
}

function parseTimeoutMs(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly defaultDbTimeoutMs: number;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly workerRuntime?: WorkerRuntimeService,
    @Optional()
    @Inject(HEALTH_CHECK_OPTIONS)
    options?: HealthCheckOptions,
  ) {
    this.defaultDbTimeoutMs =
      options?.dbTimeoutMs ??
      parseTimeoutMs(process.env.HEALTH_DB_TIMEOUT_MS, 5_000);
  }

  /**
   * Process liveness only (`DEMO_01` §5): never queries PostgreSQL or background workers.
   */
  checkLiveness(): HealthLivenessResponseDto {
    return {
      status: "ok",
      service: "nuweraa-api",
      checkedAt: new Date().toISOString(),
    };
  }

  /**
   * Fail-closed readiness check (`DEMO_01` §5, `D-09`):
   * Returns `"ready"` ONLY when PostgreSQL, background worker, and scheduler are all `"up"`.
   */
  async checkReadiness(
    overrideOptions?: HealthCheckOptions,
  ): Promise<RuntimeReadinessResponseDto> {
    const timeoutMs = overrideOptions?.dbTimeoutMs ?? this.defaultDbTimeoutMs;
    const failureReasons: string[] = [];

    const dbProbe = await this.probeDatabase(timeoutMs);
    if (dbProbe.failureReason) {
      failureReasons.push(dbProbe.failureReason);
    }

    const runtimeChecks = this.probeWorkerAndScheduler();
    failureReasons.push(...runtimeChecks.failureReasons);

    const checks: HealthReadinessChecksDto = {
      database: dbProbe.state,
      worker: runtimeChecks.worker,
      scheduler: runtimeChecks.scheduler,
    };

    const status = evaluateReadinessStatus(checks);

    return {
      status,
      service: "nuweraa-api",
      checks,
      checkedAt: new Date().toISOString(),
      failureReasons,
      ...(failureReasons.length > 0 ? { reason: failureReasons.join(" ") } : {}),
    };
  }

  private async probeDatabase(timeoutMs: number): Promise<{
    state: DependencyHealthState;
    failureReason?: string;
  }> {
    const candidate = this.prisma as PrismaProbeCandidate | undefined;
    if (!candidate) {
      return {
        state: "not_integrated",
        failureReason: "Database provider is not integrated.",
      };
    }

    const hasIsDatabaseReady = typeof candidate.isDatabaseReady === "function";
    const hasTaggedQueryRaw = typeof candidate.$queryRaw === "function";

    if (!hasIsDatabaseReady && !hasTaggedQueryRaw) {
      return {
        state: "not_integrated",
        failureReason: "Database readiness probe is not integrated.",
      };
    }

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    try {
      const probePromise = (async (): Promise<boolean> => {
        if (hasIsDatabaseReady) {
          return Boolean(await candidate.isDatabaseReady!());
        }
        await candidate.$queryRaw!`SELECT 1`;
        return true;
      })();
      // Prevent unhandled rejection if probe rejects after timeout settles.
      probePromise.catch(() => undefined);

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new DatabaseProbeTimeoutError(timeoutMs));
        }, timeoutMs);
        timeoutHandle.unref?.();
      });

      const isReady = await Promise.race([probePromise, timeoutPromise]);
      if (!isReady) {
        return {
          state: "down",
          failureReason: "Database connectivity check reported unavailable.",
        };
      }

      return { state: "up" };
    } catch (error: unknown) {
      const isTimeout = error instanceof DatabaseProbeTimeoutError;
      this.logger.warn(
        `Database readiness probe failed (${isTimeout ? "timeout" : "error"}): ${sanitizeDiagnosticLogMessage(error)}`,
      );
      return {
        state: "down",
        failureReason: isTimeout
          ? "Database connectivity check timed out."
          : "Database connectivity check failed.",
      };
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
    }
  }

  private probeWorkerAndScheduler(): {
    worker: DependencyHealthState;
    scheduler: DependencyHealthState;
    failureReasons: string[];
  } {
    if (!this.workerRuntime) {
      return {
        worker: "not_integrated",
        scheduler: "not_integrated",
        failureReasons: [
          "Background worker runtime is not integrated.",
          "Scheduler runtime is not integrated.",
        ],
      };
    }

    const failureReasons: string[] = [];
    const workerHealthy = this.workerRuntime.isWorkerHealthy();
    const schedulerHealthy = this.workerRuntime.isSchedulerHealthy();

    if (!workerHealthy) {
      failureReasons.push("Background worker heartbeat is stopped or stale.");
    }
    if (!schedulerHealthy) {
      failureReasons.push("Scheduler tick heartbeat is stopped or stale.");
    }

    return {
      worker: workerHealthy ? "up" : "down",
      scheduler: schedulerHealthy ? "up" : "down",
      failureReasons,
    };
  }
}
