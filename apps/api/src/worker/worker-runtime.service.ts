import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { DependencyHealthState, redactSensitiveString } from "@nuweraa/shared";

export const WORKER_RUNTIME_OPTIONS = "NUWERAA_WORKER_RUNTIME_OPTIONS" as const;

export interface ScheduledJobDefinition {
  readonly id: string;
  readonly name: string;
  readonly intervalMs: number;
  readonly handler: () => Promise<void> | void;
}

interface InternalScheduledJob extends ScheduledJobDefinition {
  lastRunAtMs: number | null;
  lastError: string | null;
  inFlight: boolean;
}

export interface QueuedWorkerTask {
  readonly id: string;
  readonly name: string;
  readonly enqueuedAtMs: number;
  readonly execute: () => Promise<void> | void;
}

export interface WorkerRuntimeOptions {
  readonly workerHeartbeatIntervalMs?: number;
  readonly schedulerTickIntervalMs?: number;
  readonly heartbeatStaleThresholdMs?: number;
  readonly autoStartOnInit?: boolean;
  readonly now?: () => number;
}

export interface WorkerRuntimeSnapshot {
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

function sanitizeOperationalError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSensitiveString(raw).replace(
    /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s"'<>]+/g,
    "[REDACTED_URI]",
  );
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/**
 * Shared-domain in-process background worker queue runner & periodic scheduler heartbeat runtime (`D-09`, `D-050`).
 * Runs inside the NestJS modular monolith without external brokers (no Redis/Kafka).
 * Uses `.unref()` timers so Jest and CLI processes exit cleanly without dangling handles.
 */
@Injectable()
export class WorkerRuntimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerRuntimeService.name);
  private readonly workerHeartbeatIntervalMs: number;
  private readonly schedulerTickIntervalMs: number;
  private readonly heartbeatStaleThresholdMs: number;
  private readonly autoStartOnInit: boolean;
  private readonly now: () => number;

  private workerTimer: ReturnType<typeof setInterval> | null = null;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private workerRunning = false;
  private schedulerRunning = false;
  private drainingQueue = false;

  private lastWorkerHeartbeatAtMs: number | null = null;
  private lastSchedulerTickAtMs: number | null = null;

  private readonly jobs = new Map<string, InternalScheduledJob>();
  private readonly queue: QueuedWorkerTask[] = [];
  private processedTaskCount = 0;
  private failedTaskCount = 0;
  private schedulerTickCount = 0;
  private taskSequence = 0;

  constructor(
    @Optional()
    @Inject(WORKER_RUNTIME_OPTIONS)
    options?: WorkerRuntimeOptions,
  ) {
    this.workerHeartbeatIntervalMs =
      options?.workerHeartbeatIntervalMs ??
      parsePositiveInt(process.env.NUWERAA_WORKER_HEARTBEAT_INTERVAL_MS, 5_000);
    this.schedulerTickIntervalMs =
      options?.schedulerTickIntervalMs ??
      parsePositiveInt(process.env.NUWERAA_SCHEDULER_TICK_INTERVAL_MS, 5_000);
    this.heartbeatStaleThresholdMs =
      options?.heartbeatStaleThresholdMs ??
      parsePositiveInt(process.env.NUWERAA_HEARTBEAT_STALE_THRESHOLD_MS, 20_000);
    this.autoStartOnInit = options?.autoStartOnInit ?? true;
    this.now = options?.now ?? (() => Date.now());
  }

  onModuleInit(): void {
    if (this.autoStartOnInit) {
      this.startRuntime();
    }
  }

  onModuleDestroy(): void {
    this.stopRuntime();
  }

  /**
   * Starts both the periodic worker queue heartbeat loop and the scheduler tick loop.
   * Executes an immediate initial heartbeat and scheduler tick so timestamps reflect real execution.
   */
  startRuntime(): void {
    this.startWorker();
    this.startScheduler();
  }

  /**
   * Stops both the worker queue runner and periodic scheduler cleanly.
   */
  stopRuntime(): void {
    this.stopWorker();
    this.stopScheduler();
  }

  startWorker(): void {
    if (this.workerRunning) {
      return;
    }
    this.workerRunning = true;
    void this.executeWorkerTick();
    this.workerTimer = setInterval(() => {
      void this.executeWorkerTick();
    }, this.workerHeartbeatIntervalMs);
    this.workerTimer.unref?.();
  }

  stopWorker(): void {
    this.workerRunning = false;
    if (this.workerTimer) {
      clearInterval(this.workerTimer);
      this.workerTimer = null;
    }
  }

  startScheduler(): void {
    if (this.schedulerRunning) {
      return;
    }
    this.schedulerRunning = true;
    void this.executeSchedulerTick();
    this.schedulerTimer = setInterval(() => {
      void this.executeSchedulerTick();
    }, this.schedulerTickIntervalMs);
    this.schedulerTimer.unref?.();
  }

  stopScheduler(): void {
    this.schedulerRunning = false;
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  registerJob(definition: ScheduledJobDefinition): void {
    if (!definition.id || !definition.id.trim()) {
      throw new Error("Scheduled job id must be non-empty.");
    }
    if (!Number.isFinite(definition.intervalMs) || definition.intervalMs <= 0) {
      throw new Error("Scheduled job intervalMs must be a positive number.");
    }
    this.jobs.set(definition.id, {
      ...definition,
      lastRunAtMs: null,
      lastError: null,
      inFlight: false,
    });
  }

  unregisterJob(jobId: string): boolean {
    return this.jobs.delete(jobId);
  }

  getRegisteredJobCount(): number {
    return this.jobs.size;
  }

  enqueueTask(name: string, execute: () => Promise<void> | void): string {
    this.taskSequence += 1;
    const id = `task-${this.taskSequence}`;
    this.queue.push({
      id,
      name,
      enqueuedAtMs: this.now(),
      execute,
    });
    if (this.workerRunning) {
      void this.executeWorkerTick();
    }
    return id;
  }

  async executeWorkerTick(): Promise<void> {
    if (!this.workerRunning) {
      return;
    }
    this.lastWorkerHeartbeatAtMs = this.now();
    if (this.drainingQueue) {
      return;
    }
    this.drainingQueue = true;
    try {
      while (this.workerRunning && this.queue.length > 0) {
        const nextTask = this.queue.shift();
        if (!nextTask) break;
        try {
          await nextTask.execute();
          this.processedTaskCount += 1;
        } catch (err: unknown) {
          this.failedTaskCount += 1;
          this.logger.warn(
            `Worker task "${nextTask.name}" (${nextTask.id}) failed: ${sanitizeOperationalError(err)}`,
          );
        }
        this.lastWorkerHeartbeatAtMs = this.now();
      }
    } finally {
      this.drainingQueue = false;
    }
  }

  async executeSchedulerTick(): Promise<void> {
    if (!this.schedulerRunning) {
      return;
    }
    const tickStartedAt = this.now();
    this.lastSchedulerTickAtMs = tickStartedAt;
    this.schedulerTickCount += 1;

    for (const job of this.jobs.values()) {
      if (!this.schedulerRunning) break;
      if (job.inFlight) continue;
      const due =
        job.lastRunAtMs === null || tickStartedAt - job.lastRunAtMs >= job.intervalMs;
      if (!due) continue;

      job.inFlight = true;
      job.lastRunAtMs = tickStartedAt;
      try {
        await job.handler();
        job.lastError = null;
      } catch (err: unknown) {
        const safeError = sanitizeOperationalError(err);
        job.lastError = safeError;
        this.logger.warn(
          `Scheduled job "${job.name}" (${job.id}) failed: ${safeError}`,
        );
      } finally {
        job.inFlight = false;
        if (this.schedulerRunning) {
          this.lastSchedulerTickAtMs = this.now();
        }
      }
    }
  }

  isWorkerHealthy(referenceNowMs: number = this.now()): boolean {
    if (!this.workerRunning || this.lastWorkerHeartbeatAtMs === null) {
      return false;
    }
    const elapsedMs = referenceNowMs - this.lastWorkerHeartbeatAtMs;
    return elapsedMs >= 0 && elapsedMs <= this.heartbeatStaleThresholdMs;
  }

  isSchedulerHealthy(referenceNowMs: number = this.now()): boolean {
    if (!this.schedulerRunning || this.lastSchedulerTickAtMs === null) {
      return false;
    }
    const elapsedMs = referenceNowMs - this.lastSchedulerTickAtMs;
    return elapsedMs >= 0 && elapsedMs <= this.heartbeatStaleThresholdMs;
  }

  getWorkerDependencyState(referenceNowMs: number = this.now()): DependencyHealthState {
    return this.isWorkerHealthy(referenceNowMs) ? "up" : "down";
  }

  getSchedulerDependencyState(referenceNowMs: number = this.now()): DependencyHealthState {
    return this.isSchedulerHealthy(referenceNowMs) ? "up" : "down";
  }

  getSnapshot(referenceNowMs: number = this.now()): WorkerRuntimeSnapshot {
    const workerAge =
      this.lastWorkerHeartbeatAtMs !== null
        ? Math.max(0, referenceNowMs - this.lastWorkerHeartbeatAtMs)
        : null;
    const schedulerAge =
      this.lastSchedulerTickAtMs !== null
        ? Math.max(0, referenceNowMs - this.lastSchedulerTickAtMs)
        : null;

    return {
      workerRunning: this.workerRunning,
      schedulerRunning: this.schedulerRunning,
      workerState: this.getWorkerDependencyState(referenceNowMs),
      schedulerState: this.getSchedulerDependencyState(referenceNowMs),
      lastWorkerHeartbeatAt:
        this.lastWorkerHeartbeatAtMs !== null
          ? new Date(this.lastWorkerHeartbeatAtMs).toISOString()
          : null,
      lastSchedulerTickAt:
        this.lastSchedulerTickAtMs !== null
          ? new Date(this.lastSchedulerTickAtMs).toISOString()
          : null,
      workerHeartbeatAgeMs: workerAge,
      schedulerTickAgeMs: schedulerAge,
      heartbeatStaleThresholdMs: this.heartbeatStaleThresholdMs,
      registeredJobs: this.jobs.size,
      pendingQueueDepth: this.queue.length,
      processedTaskCount: this.processedTaskCount,
      failedTaskCount: this.failedTaskCount,
      schedulerTickCount: this.schedulerTickCount,
    };
  }
}
