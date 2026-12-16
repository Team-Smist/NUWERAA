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

function overallBadgeMeta(state: RuntimeHealthUiState): {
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
): { readonly label: string; readonly toneClass: string } {
  if (isLoading) {
    return { label: "Checking…", toneClass: "tone-neutral" };
  }
  switch (state) {
    case "up":
      return { label: "Up", toneClass: "tone-ready" };
    case "degraded":
      return { label: "Degraded", toneClass: "tone-degraded" };
    case "not_integrated":
      return { label: "Not integrated", toneClass: "tone-degraded" };
    case "down":
      return { label: "Down", toneClass: "tone-unavailable" };
    default:
      return { label: "Unavailable", toneClass: "tone-unavailable" };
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
  const meta = overallBadgeMeta(effectiveState);

  return (
    <button
      type="button"
      className={`topbar-health-pill ${meta.toneClass}`}
      onClick={onClick}
      title="View or refresh runtime health status"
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
  const badge = overallBadgeMeta(health.state);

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
      aria-labelledby="runtime-health-heading"
      data-testid="runtime-health-panel"
    >
      <div className="surface-toolbar">
        <div className="toolbar-title-group">
          <span className="section-icon-box">
            <Icon name="health" />
          </span>
          <div>
            <h2 id="runtime-health-heading">Runtime Health & Readiness</h2>
            <p>
              Truthful checks against <code>/api/v1/health/live</code> and{" "}
              <code>/api/v1/health/ready</code> (HTTP 503 payloads parsed).
            </p>
          </div>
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
            <Icon name="refresh" className={isRefreshing ? "icon-svg spin" : "icon-svg"} />
            <span>{isRefreshing ? "Checking…" : "Refresh checks"}</span>
          </button>
        </div>
      </div>

      <div className="health-dependency-grid">
        <article className={`dependency-card ${apiTone.toneClass}`} data-testid="health-check-api">
          <div className="dependency-card-top">
            <span className="dependency-name">API Process (Liveness)</span>
            <span className={`dependency-badge ${apiTone.toneClass}`}>{apiTone.label}</span>
          </div>
          <p className="dependency-detail">
            {isInitialLoading ? "Probing process liveness…" : health.apiStatusLabel}
          </p>
        </article>

        <article className={`dependency-card ${dbTone.toneClass}`} data-testid="health-check-database">
          <div className="dependency-card-top">
            <span className="dependency-name">PostgreSQL Database</span>
            <span className={`dependency-badge ${dbTone.toneClass}`}>{dbTone.label}</span>
          </div>
          <p className="dependency-detail">
            State: <code>{isInitialLoading ? "loading" : health.checks.database}</code>
          </p>
        </article>

        <article className={`dependency-card ${workerTone.toneClass}`} data-testid="health-check-worker">
          <div className="dependency-card-top">
            <span className="dependency-name">Background Worker</span>
            <span className={`dependency-badge ${workerTone.toneClass}`}>{workerTone.label}</span>
          </div>
          <p className="dependency-detail">
            State: <code>{isInitialLoading ? "loading" : health.checks.worker}</code>
          </p>
        </article>

        <article className={`dependency-card ${schedulerTone.toneClass}`} data-testid="health-check-scheduler">
          <div className="dependency-card-top">
            <span className="dependency-name">Scheduler Tick</span>
            <span className={`dependency-badge ${schedulerTone.toneClass}`}>
              {schedulerTone.label}
            </span>
          </div>
          <p className="dependency-detail">
            State: <code>{isInitialLoading ? "loading" : health.checks.scheduler}</code>
          </p>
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
                : "Readiness failure diagnostics (safe details only)"}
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
          <span className="timestamp-label">Last server check</span>
          <strong data-testid="health-last-checked">
            {isInitialLoading
              ? "Checking…"
              : formattedLastChecked ?? "Unavailable (no API response)"}
          </strong>
        </div>
        <div className="timestamp-item">
          <span className="timestamp-label">Last successful ready check</span>
          <strong data-testid="health-last-successful">
            {formattedLastReady ?? "Not yet ready"}
          </strong>
        </div>
        <div className="timestamp-item">
          <span className="timestamp-label">Readiness profile</span>
          <strong>
            <code>{isInitialLoading ? "checking" : health.readinessStatus}</code>
          </strong>
        </div>
      </div>
    </section>
  );
}
