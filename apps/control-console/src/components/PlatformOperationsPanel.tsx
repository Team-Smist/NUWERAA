import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";
import {
  isPlatformOperationalActionAllowed,
  PLATFORM_OPERATIONAL_ACTIONS,
  type PlatformOperationalAction,
  type PlatformOperationalActionResponseDto,
  type PlatformRuntimeOverviewDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  executePlatformOperationalAction,
  fetchPlatformRuntimeOverview,
  isSessionInvalidationErrorCode,
  type ParsedApiError,
  type PlatformActorView,
} from "../api";
import { Icon } from "./Icons";

const ACTION_LABELS: Readonly<Record<PlatformOperationalAction, string>> = {
  TRIGGER_WORKER_TICK: "Trigger Worker Tick",
  TRIGGER_SCHEDULER_TICK: "Trigger Scheduler Tick",
  RESTART_WORKER: "Restart Worker Loop",
  RESTART_SCHEDULER: "Restart Scheduler Loop",
};

export function PlatformOperationsPanel({
  actor,
  onSessionInvalidated,
  onAfterAction,
}: {
  readonly actor: PlatformActorView;
  readonly onSessionInvalidated: (error: ParsedApiError) => void;
  readonly onAfterAction: () => Promise<void>;
}): JSX.Element {
  const [overview, setOverview] = useState<PlatformRuntimeOverviewDto | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<ParsedApiError | null>(null);
  const [reason, setReason] = useState("Routine operator runtime check");
  const [executingAction, setExecutingAction] =
    useState<PlatformOperationalAction | null>(null);
  const [actionError, setActionError] = useState<ParsedApiError | null>(null);
  const [actionResult, setActionResult] =
    useState<PlatformOperationalActionResponseDto | null>(null);

  const loadRuntime = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPlatformRuntimeOverview();
      setOverview(data);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError) {
        const parsed: ParsedApiError = {
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        };
        if (isSessionInvalidationErrorCode(err.code)) {
          onSessionInvalidated(parsed);
          return;
        }
        setLoadError(parsed);
      } else {
        setLoadError({
          status: 0,
          code: "UNEXPECTED_ERROR",
          message: "Failed to load platform runtime telemetry.",
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [onSessionInvalidated]);

  useEffect(() => {
    void loadRuntime();
  }, [loadRuntime]);

  async function handleRunAction(
    action: PlatformOperationalAction,
  ): Promise<void> {
    setActionError(null);
    setActionResult(null);
    setExecutingAction(action);
    try {
      const result = await executePlatformOperationalAction({
        action,
        reason: reason.trim(),
      });
      setActionResult(result);
      await Promise.all([loadRuntime(), onAfterAction()]);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError) {
        const parsed: ParsedApiError = {
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        };
        if (isSessionInvalidationErrorCode(err.code)) {
          onSessionInvalidated(parsed);
          return;
        }
        setActionError(parsed);
      } else {
        setActionError({
          status: 0,
          code: "UNEXPECTED_ERROR",
          message: "Unexpected error executing allowlisted operational action.",
        });
      }
    } finally {
      setExecutingAction(null);
    }
  }

  const canRunActions = PLATFORM_OPERATIONAL_ACTIONS.some((action) =>
    isPlatformOperationalActionAllowed(actor.role, action),
  );

  return (
    <div className="ops-runtime-stack" data-testid="platform-operations-panel">
      <section className="surface">
        <div className="surface-toolbar">
          <div>
            <h2>Worker, Scheduler &amp; Advisory AI Telemetry</h2>
            <p>
              Authenticated platform view from{" "}
              <code>GET /api/v1/platform/operations/runtime</code>
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void loadRuntime()}
            disabled={isLoading}
            data-testid="refresh-runtime-telemetry-button"
          >
            <Icon name="refresh" className={isLoading ? "spin-icon" : undefined} />
            <span>{isLoading ? "Loading…" : "Refresh telemetry"}</span>
          </button>
        </div>

        {loadError && (
          <div className="platform-auth-body">
            <div className="api-error-banner" role="alert">
              <div className="api-error-header">
                <Icon name="error" />
                <strong>{loadError.code}</strong>
              </div>
              <p>{loadError.message}</p>
            </div>
          </div>
        )}

        {overview && (
          <>
            <div className="health-grid">
              <article className="health-tile">
                <span>WORKER QUEUE</span>
                <strong data-testid="worker-processed-count">
                  {overview.workerRuntime.processedTaskCount} processed
                </strong>
                <small>
                  Pending: {overview.workerRuntime.pendingQueueDepth} · Failed:{" "}
                  {overview.workerRuntime.failedTaskCount}
                </small>
              </article>

              <article className="health-tile">
                <span>SCHEDULER TICKS</span>
                <strong data-testid="scheduler-tick-count">
                  {overview.workerRuntime.schedulerTickCount} ticks
                </strong>
                <small>
                  Registered jobs: {overview.workerRuntime.registeredJobs} ·
                  Threshold: {overview.workerRuntime.heartbeatStaleThresholdMs}ms
                </small>
              </article>

              <article className="health-tile">
                <span>ADVISORY AI ADAPTER</span>
                <strong data-testid="ai-advisory-mode">
                  {overview.aiAdvisory.configured
                    ? `Live (${overview.aiAdvisory.model})`
                    : "Deterministic Fallback"}
                </strong>
                <small>
                  Provider: {overview.aiAdvisory.providerName} · Timeout:{" "}
                  {overview.aiAdvisory.timeoutMs}ms
                </small>
              </article>

              <article className="health-tile">
                <span>AI SAFETY BOUNDARY</span>
                <strong>Advisory Only (D-049)</strong>
                <small>
                  {overview.aiAdvisory.capabilities.length} bounded capabilities ·
                  Zero mutation authority
                </small>
              </article>
            </div>

            <div className="jobs-list-section">
              <div className="jobs-list-header">
                <h3>Registered Coordinator Job Contracts (D-09)</h3>
                <span className="count-label">
                  {overview.scheduledJobs.length} REGISTERED
                </span>
              </div>
              <div className="jobs-list-grid">
                {overview.scheduledJobs.map((job) => (
                  <article className="job-card" key={job.id}>
                    <div className="job-card-top">
                      <strong>{job.name}</strong>
                      <span
                        className={`dep-pill ${
                          job.lastError ? "tone-unavailable" : "tone-ready"
                        }`}
                      >
                        {job.inFlight
                          ? "In Flight"
                          : job.lastError
                            ? "Error"
                            : "Healthy"}
                      </span>
                    </div>
                    <small>
                      ID: <code>{job.id}</code> · Interval:{" "}
                      {Math.round(job.intervalMs / 1000)}s · Last run:{" "}
                      {job.lastRunAt
                        ? new Date(job.lastRunAt).toLocaleString()
                        : "Pending tick"}
                    </small>
                    {job.lastError && (
                      <p className="job-error-text">{job.lastError}</p>
                    )}
                  </article>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      <section className="surface" data-testid="allowlisted-actions-surface">
        <div className="surface-toolbar">
          <div>
            <h2>Allowlisted Worker &amp; Scheduler Actions</h2>
            <p>
              Calls <code>POST /api/v1/platform/operations/actions</code> — every
              action requires an explicit reason and emits an append-only{" "}
              <code>AuditEvent</code>.
            </p>
          </div>
          <span className="count-label">
            {canRunActions ? "ALLOWLISTED ONLY" : "READ-ONLY ROLE"}
          </span>
        </div>

        <div className="platform-auth-body">
          {!canRunActions ? (
            <div
              className="session-expired-banner"
              role="status"
              data-testid="ops-actions-readonly-notice"
            >
              <Icon name="lock" />
              <div>
                <strong>Restricted to Platform Super Admin &amp; Operations Agent</strong>
                <p>
                  Your role (<code>{actor.role}</code>) has read-only runtime
                  visibility. Infrastructure actions are denied both here and on
                  the NestJS backend.
                </p>
              </div>
            </div>
          ) : (
            <>
              {actionError && (
                <div
                  className="api-error-banner"
                  role="alert"
                  data-testid="ops-action-error"
                >
                  <div className="api-error-header">
                    <Icon name="error" />
                    <strong>{actionError.code}</strong>
                  </div>
                  <p>{actionError.message}</p>
                </div>
              )}

              {actionResult && (
                <div
                  className="invite-success-banner"
                  role="status"
                  data-testid="ops-action-success"
                >
                  <div className="invite-success-header">
                    <Icon name="check" />
                    <strong>
                      Executed {actionResult.action} (AuditEvent recorded)
                    </strong>
                  </div>
                  <p>
                    Executed at{" "}
                    {new Date(actionResult.executedAt).toLocaleString()} by{" "}
                    <code>{actionResult.executedByRole}</code>. Scheduler ticks:{" "}
                    {actionResult.workerRuntime.schedulerTickCount}.
                  </p>
                </div>
              )}

              <label className="form-field">
                Operational reason (mandatory for audit trail)
                <input
                  type="text"
                  name="operationReason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="State reason for operational action"
                  disabled={executingAction !== null}
                />
              </label>

              <div className="allowlisted-actions-row">
                {PLATFORM_OPERATIONAL_ACTIONS.map((action) => (
                  <button
                    key={action}
                    type="button"
                    className="secondary-button"
                    disabled={
                      executingAction !== null || reason.trim().length < 3
                    }
                    onClick={() => void handleRunAction(action)}
                    data-testid={`ops-action-${action}`}
                  >
                    <Icon name="health" />
                    <span>
                      {executingAction === action
                        ? "Executing…"
                        : ACTION_LABELS[action]}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
