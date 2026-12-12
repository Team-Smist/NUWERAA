import type { JSX } from "react";
import type {
  DependencyDisplayState,
  RuntimeHealthSnapshot,
  RuntimeHealthUiState,
} from "../api";
import { Icon } from "./Icons";

function formatTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

export function overallHealthBadgeMeta(state: RuntimeHealthUiState): {
  readonly label: string;
  readonly toneClass: string;
} {
  switch (state) {
    case "loading":
      return { label: "Checking health…", toneClass: "tone-neutral" };
    case "ready":
      return { label: "All dependencies ready", toneClass: "tone-ready" };
    case "degraded":
      return { label: "Degraded / not ready", toneClass: "tone-degraded" };
    case "unavailable":
      return { label: "API unavailable", toneClass: "tone-unavailable" };
  }
}

function dependencyTone(
  state: DependencyDisplayState,
  isLoading: boolean,
): { readonly label: string; readonly toneClass: string; readonly detail: string } {
  if (isLoading) {
    return {
      label: "Checking…",
      toneClass: "tone-neutral",
      detail: "Probing dependency status…",
    };
  }
  switch (state) {
    case "up":
      return {
        label: "Up",
        toneClass: "tone-ready",
        detail: "Verified healthy by API readiness probe",
      };
    case "degraded":
      return {
        label: "Degraded",
        toneClass: "tone-degraded",
        detail: "Dependency reported degraded",
      };
    case "not_integrated":
      return {
        label: "Not integrated",
        toneClass: "tone-degraded",
        detail: "Fail-closed: probe not integrated",
      };
    case "down":
      return {
        label: "Down",
        toneClass: "tone-unavailable",
        detail: "Fail-closed: dependency unavailable",
      };
    default:
      return {
        label: "Unavailable",
        toneClass: "tone-unavailable",
        detail: "No readiness payload received",
      };
  }
}

export function TopbarHealthBadge({
  health,
  isRefreshing,
  onClick,
}: {
  readonly health: RuntimeHealthSnapshot;
  readonly isRefreshing: boolean;
  readonly onClick: () => void;
}): JSX.Element {
  const effectiveState: RuntimeHealthUiState =
    isRefreshing && health.state === "loading" ? "loading" : health.state;
  const meta = overallHealthBadgeMeta(effectiveState);

  return (
    <button
      type="button"
      className={`topbar-health-pill ${meta.toneClass}`}
      onClick={onClick}
      title="Open Health & incidents and refresh runtime checks"
      data-testid="topbar-health-indicator"
    >
      <span className="status-indicator-dot" aria-hidden="true" />
      <span>{meta.label}</span>
    </button>
  );
}

export function RuntimeHealthPanel({
  health,
  isRefreshing,
  onRefresh,
}: {
  readonly health: RuntimeHealthSnapshot;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}): JSX.Element {
  const isInitialLoading = health.state === "loading";
  const badge = overallHealthBadgeMeta(health.state);

  const apiTone = isInitialLoading
    ? { label: "Checking…", toneClass: "tone-neutral" }
    : health.apiLive
      ? { label: "Live", toneClass: "tone-ready" }
      : { label: "Unreachable", toneClass: "tone-unavailable" };

  const dbTone = dependencyTone(health.checks.database, isInitialLoading);
  const workerTone = dependencyTone(health.checks.worker, isInitialLoading);
  const schedulerTone = dependencyTone(health.checks.scheduler, isInitialLoading);

  const formattedLastChecked = formatTimestamp(health.lastCheckedAt);
  const formattedLastReady = formatTimestamp(health.lastSuccessfulCheckAt);

  return (
    <section
      className="surface health-surface"
      aria-labelledby="control-runtime-health-heading"
      data-testid="runtime-health-panel"
    >
      <div className="surface-toolbar">
        <div>
          <h2 id="control-runtime-health-heading">Service readiness</h2>
          <p>
            Live runtime status from <code>GET /api/v1/health/live</code> and{" "}
            <code>GET /api/v1/health/ready</code> (HTTP 503 diagnostics parsed).
          </p>
        </div>
        <div className="toolbar-actions">
          <span
            className={`status-pill ${badge.toneClass}`}
            data-testid="runtime-health-status-badge"
          >
            <span className="status-indicator-dot" aria-hidden="true" />
            {badge.label}
          </span>
          <button
            type="button"
            className="secondary-button"
            onClick={onRefresh}
            disabled={isRefreshing}
            data-testid="refresh-health-button"
          >
            <Icon
              name="refresh"
              className={isRefreshing ? "spin-icon" : undefined}
            />
            <span>{isRefreshing ? "Checking…" : "Refresh checks"}</span>
          </button>
        </div>
      </div>

      <div className="health-grid">
        <article
          className={`health-tile ${apiTone.toneClass}`}
          data-testid="health-check-api"
        >
          <div className="health-tile-head">
            <span>API</span>
            <em className={`dep-pill ${apiTone.toneClass}`}>{apiTone.label}</em>
          </div>
          <strong>{health.apiStatusLabel}</strong>
          <small>
            {isInitialLoading
              ? "Checking /api/v1/health/live…"
              : health.apiLive
                ? "Process liveness verified"
                : "API process unreachable"}
          </small>
        </article>

        <article
          className={`health-tile ${dbTone.toneClass}`}
          data-testid="health-check-database"
        >
          <div className="health-tile-head">
            <span>Database</span>
            <em className={`dep-pill ${dbTone.toneClass}`}>{dbTone.label}</em>
          </div>
          <strong>{isInitialLoading ? "loading" : health.checks.database}</strong>
          <small>{dbTone.detail}</small>
        </article>

        <article
          className={`health-tile ${workerTone.toneClass}`}
          data-testid="health-check-worker"
        >
          <div className="health-tile-head">
            <span>Worker</span>
            <em className={`dep-pill ${workerTone.toneClass}`}>{workerTone.label}</em>
          </div>
          <strong>{isInitialLoading ? "loading" : health.checks.worker}</strong>
          <small>{workerTone.detail}</small>
        </article>

        <article
          className={`health-tile ${schedulerTone.toneClass}`}
          data-testid="health-check-scheduler"
        >
          <div className="health-tile-head">
            <span>Scheduler</span>
            <em className={`dep-pill ${schedulerTone.toneClass}`}>
              {schedulerTone.label}
            </em>
          </div>
          <strong>{isInitialLoading ? "loading" : health.checks.scheduler}</strong>
          <small>{schedulerTone.detail}</small>
        </article>
      </div>

      {health.failureReasons.length > 0 && (
        <div
          className={`health-failure-box ${
            health.state === "unavailable" ? "tone-unavailable" : "tone-degraded"
          }`}
          role="status"
          data-testid="health-failure-reasons"
        >
          <div className="failure-box-header">
            <Icon name={health.state === "unavailable" ? "error" : "warning"} />
            <strong>
              {health.state === "unavailable"
                ? "API unreachable — fail-closed"
                : "Readiness diagnostics (safe failure reasons)"}
            </strong>
          </div>
          <ul>
            {health.failureReasons.map((reason, index) => (
              <li key={`${index}-${reason}`}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="health-timestamps">
        <div className="timestamp-item">
          <span>Last server check</span>
          <strong data-testid="health-last-checked">
            {isInitialLoading
              ? "Checking…"
              : formattedLastChecked ?? "Unavailable (no API response)"}
          </strong>
        </div>
        <div className="timestamp-item">
          <span>Last successful ready check</span>
          <strong data-testid="health-last-successful">
            {formattedLastReady ?? "Not yet ready"}
          </strong>
        </div>
        <div className="timestamp-item">
          <span>Readiness state</span>
          <strong>
            <code>{isInitialLoading ? "checking" : health.readinessStatus}</code>
          </strong>
        </div>
      </div>
    </section>
  );
}
