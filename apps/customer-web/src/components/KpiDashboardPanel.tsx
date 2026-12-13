import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, JSX } from "react";
import type {
  CustomerKpiDashboardResponseDto,
  KpiPeriodTypeCode,
  KpiSummaryItemDto,
  TriggerKpiEvaluationResponseDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  fetchCustomerKpiDashboard,
  fetchMyKpis,
  fetchTeamKpis,
  triggerKpiEvaluation,
  type CustomerActorView,
  type ParsedApiError,
} from "../api";
import { Icon } from "./Icons";
import { formatKpiDisplayValue, KpiDetailDrawer } from "./KpiDetailDrawer";
import { KpiStatusBadge } from "./KpiStatusBadge";

type DashboardLoadState =
  | { readonly status: "loading" }
  | { readonly status: "unauthorized"; readonly error: ParsedApiError }
  | { readonly status: "error"; readonly error: ParsedApiError }
  | { readonly status: "ready"; readonly data: CustomerKpiDashboardResponseDto };

type ActiveKpiTab = "team" | "me";

function parseInitialDeepLinkTeamId(): string {
  if (typeof window === "undefined") return "";
  const searchParams = new URLSearchParams(window.location.search);
  const fromQuery = searchParams.get("teamId");
  if (fromQuery && fromQuery.trim().length > 0) {
    return fromQuery.trim();
  }
  const hash = window.location.hash;
  if (hash.includes("teamId=")) {
    const idx = hash.indexOf("teamId=");
    const raw = hash.slice(idx + "teamId=".length).split("&")[0];
    return decodeURIComponent(raw).trim();
  }
  return "";
}

function toParsedError(err: unknown, fallbackMessage: string): ParsedApiError {
  if (err instanceof ApiRequestError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      traceId: err.traceId,
    };
  }
  return {
    status: 500,
    code: "CLIENT_ERROR",
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

function isAuthDenial(err: ParsedApiError): boolean {
  return (
    err.status === 401 ||
    err.status === 403 ||
    err.code === "SCOPE_DENIED" ||
    err.code === "PERMISSION_DENIED"
  );
}

function formatRoleScopeHeading(
  actor: CustomerActorView,
  roleScope?: CustomerKpiDashboardResponseDto["roleScope"],
): string {
  if (roleScope === "ORG" || actor.role === "SUPER_ADMIN") {
    return "Organization-Wide KPI Overview (Customer Super Admin)";
  }
  if (roleScope === "ORG_UNIT" || actor.role === "ADMIN") {
    return "Scoped Organization Unit & Team KPIs (Customer Admin)";
  }
  if (roleScope === "TEAM" || actor.role === "TEAM_LEADER") {
    return "Assigned Team KPI Monitoring (Team Leader · Read-Only)";
  }
  return "Authorized Personal & Team KPI Monitoring (Member · Read-Only)";
}

function defaultPeriodDates(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

export function KpiDashboardPanel({
  actor,
}: {
  readonly actor: CustomerActorView;
}): JSX.Element {
  const isSuspended = actor.tenantLifecycleState === "SUSPENDED";
  const canTriggerEvaluation =
    !isSuspended &&
    (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") &&
    actor.permissionCodes.includes("ADMINISTER");

  const initialDeepLinkTeam = useMemo(() => parseInitialDeepLinkTeamId(), []);

  const [activeTab, setActiveTab] = useState<ActiveKpiTab>(
    actor.role === "MEMBER" && !initialDeepLinkTeam ? "me" : "team",
  );
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>(
    initialDeepLinkTeam,
  );
  const [deepLinkTeamInput, setDeepLinkTeamInput] = useState<string>(
    initialDeepLinkTeam,
  );

  const [loadState, setLoadState] = useState<DashboardLoadState>({
    status: "loading",
  });
  const [selectedItem, setSelectedItem] = useState<KpiSummaryItemDto | null>(
    null,
  );

  // Admin / Super Admin deterministic evaluation trigger state (Demo 09)
  const defaultPeriod = useMemo(() => defaultPeriodDates(), []);
  const [evalAssignmentId, setEvalAssignmentId] = useState<string>("");
  const [evalPeriodType, setEvalPeriodType] =
    useState<KpiPeriodTypeCode>("MONTHLY");
  const [evalPeriodStart, setEvalPeriodStart] = useState<string>(
    defaultPeriod.start,
  );
  const [evalPeriodEnd, setEvalPeriodEnd] = useState<string>(defaultPeriod.end);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);
  const [evalOutcome, setEvalOutcome] = useState<
    | { readonly status: "idle" }
    | { readonly status: "error"; readonly error: ParsedApiError }
    | { readonly status: "success"; readonly result: TriggerKpiEvaluationResponseDto }
  >({ status: "idle" });

  const loadKpis = useCallback(async (): Promise<void> => {
    setLoadState({ status: "loading" });
    try {
      let data: CustomerKpiDashboardResponseDto;
      if (activeTab === "me") {
        data = await fetchMyKpis(undefined);
      } else if (selectedTeamFilter.trim().length > 0) {
        data = await fetchTeamKpis(undefined, selectedTeamFilter.trim());
      } else {
        data = await fetchCustomerKpiDashboard(undefined);
      }
      setLoadState({ status: "ready", data });
    } catch (err: unknown) {
      const parsed = toParsedError(
        err,
        "Unable to fetch role-scoped KPI monitoring data.",
      );
      if (isAuthDenial(parsed)) {
        setLoadState({ status: "unauthorized", error: parsed });
      } else {
        setLoadState({ status: "error", error: parsed });
      }
    }
  }, [activeTab, selectedTeamFilter]);

  useEffect(() => {
    void loadKpis();
  }, [loadKpis]);

  const displayedItems: readonly KpiSummaryItemDto[] = useMemo(() => {
    if (loadState.status !== "ready") return [];
    return activeTab === "me"
      ? loadState.data.myPerformanceItems
      : loadState.data.teamSummaryItems;
  }, [loadState, activeTab]);

  // Pre-populate Admin evaluation selector with first visible assignment ID when ready
  useEffect(() => {
    if (
      canTriggerEvaluation &&
      !evalAssignmentId &&
      loadState.status === "ready"
    ) {
      const first =
        loadState.data.teamSummaryItems[0] ??
        loadState.data.myPerformanceItems[0];
      if (first) {
        setEvalAssignmentId(first.assignmentId);
      }
    }
  }, [canTriggerEvaluation, evalAssignmentId, loadState]);

  const hasNoDataItems = displayedItems.some(
    (item) =>
      item.statusCode === "NO_DATA" || item.calculationOutcome === "NO_DATA",
  );
  const hasStaleItems = displayedItems.some(
    (item) =>
      item.statusCode === "STALE" || item.calculationOutcome === "STALE",
  );
  const totalActiveBreaches = displayedItems.reduce(
    (sum, item) => sum + item.activeBreachCount,
    0,
  );

  function handleApplyTeamScope(e: FormEvent): void {
    e.preventDefault();
    setActiveTab("team");
    setSelectedTeamFilter(deepLinkTeamInput.trim());
  }

  function handleResetTeamScope(): void {
    setDeepLinkTeamInput("");
    setSelectedTeamFilter("");
    setActiveTab("team");
  }

  async function handleRunEvaluation(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!canTriggerEvaluation || !evalAssignmentId.trim()) return;
    setIsEvaluating(true);
    setEvalOutcome({ status: "idle" });
    try {
      const result = await triggerKpiEvaluation(undefined, {
        assignmentId: evalAssignmentId.trim(),
        periodType: evalPeriodType,
        periodStart: evalPeriodStart,
        periodEnd: evalPeriodEnd,
      });
      setEvalOutcome({ status: "success", result });
      await loadKpis();
    } catch (err: unknown) {
      setEvalOutcome({
        status: "error",
        error: toParsedError(err, "Failed to run deterministic KPI calculation."),
      });
    } finally {
      setIsEvaluating(false);
    }
  }

  return (
    <div className="content-stack" data-testid="kpi-dashboard-panel">
      {/* Header & Role-Scope Context */}
      <section className="surface">
        <div className="surface-toolbar">
          <div className="toolbar-title-group">
            <span className="section-icon-box">
              <Icon name="kpis" />
            </span>
            <div>
              <h2>
                {formatRoleScopeHeading(
                  actor,
                  loadState.status === "ready"
                    ? loadState.data.roleScope
                    : undefined,
                )}
              </h2>
              <p>
                Server-derived scope for <code>{actor.role}</code> (
                {actor.teamScopeIds.length} Team(s),{" "}
                {actor.organizationUnitScopeIds.length} OU(s)). Deterministic KPI
                truth cannot be edited from monitoring views.
              </p>
            </div>
          </div>

          <div className="toolbar-actions">
            <div className="kpi-tab-bar" role="tablist" aria-label="KPI Views">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "team"}
                className={`kpi-tab-btn ${activeTab === "team" ? "kpi-tab-btn-active" : ""}`}
                onClick={() => setActiveTab("team")}
                data-testid="kpi-tab-team"
              >
                {actor.role === "SUPER_ADMIN" || actor.role === "ADMIN"
                  ? "Scoped Overview"
                  : "Team Performance"}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "me"}
                className={`kpi-tab-btn ${activeTab === "me" ? "kpi-tab-btn-active" : ""}`}
                onClick={() => setActiveTab("me")}
                data-testid="kpi-tab-me"
              >
                My Performance (TL-UI-021)
              </button>
            </div>

            <button
              type="button"
              className="secondary-button"
              onClick={() => void loadKpis()}
              disabled={loadState.status === "loading"}
              data-testid="kpi-refresh-button"
            >
              <Icon
                name="refresh"
                className={
                  loadState.status === "loading" ? "icon-svg spin" : "icon-svg"
                }
              />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Team Scope Selector / IDOR Probe Control */}
        {activeTab === "team" && (
          <form
            className="kpi-scope-toolbar"
            onSubmit={handleApplyTeamScope}
            data-testid="kpi-team-scope-form"
          >
            <div className="kpi-scope-chips">
              <span className="detail-label">Authorized Team Scope</span>
              <button
                type="button"
                className={`kpi-scope-chip ${selectedTeamFilter === "" ? "kpi-scope-chip-active" : ""}`}
                onClick={handleResetTeamScope}
                data-testid="kpi-scope-all-btn"
              >
                All Authorized Scope
              </button>
              {actor.teamScopeIds.map((teamId) => (
                <button
                  key={teamId}
                  type="button"
                  className={`kpi-scope-chip ${selectedTeamFilter === teamId ? "kpi-scope-chip-active" : ""}`}
                  onClick={() => {
                    setDeepLinkTeamInput(teamId);
                    setSelectedTeamFilter(teamId);
                  }}
                  data-testid={`kpi-scope-team-${teamId}`}
                >
                  Team: <code>{teamId.slice(0, 8)}…</code>
                </button>
              ))}
            </div>

            <div className="kpi-team-probe-group">
              <label htmlFor="kpi-team-id-input" className="kpi-sr-only">
                Team ID filter
              </label>
              <input
                id="kpi-team-id-input"
                type="text"
                className="kpi-input"
                placeholder="Filter by Team UUID…"
                value={deepLinkTeamInput}
                onChange={(e) => setDeepLinkTeamInput(e.target.value)}
                data-testid="kpi-team-id-input"
              />
              <button
                type="submit"
                className="secondary-button"
                data-testid="kpi-apply-team-filter-btn"
              >
                Query Team
              </button>
            </div>
          </form>
        )}

        {/* Strict Blueprint Boundary Callout for Team Leader / Member */}
        {(actor.role === "TEAM_LEADER" || actor.role === "MEMBER") && (
          <div className="ergonomics-notice" data-testid="kpi-readonly-boundary">
            <Icon name="lock" />
            <span>
              <strong>Read-Only KPI Governance (TL-F-056 / TL-F-110):</strong>{" "}
              {actor.role === "TEAM_LEADER"
                ? "Team Leaders monitor assigned Team KPIs and separate personal KPIs (My Performance) without editing formulas, definitions, targets, thresholds, or triggering manual overrides."
                : "Members view only their authorized personal and primary team KPIs without editing KPI definitions or targets."}
            </span>
          </div>
        )}
      </section>

      {/* State 1: Loading */}
      {loadState.status === "loading" && (
        <section
          className="surface session-loading-card"
          aria-busy="true"
          data-testid="kpi-loading-state"
        >
          <div className="loading-pulse-row">
            <Icon name="clock" />
            <div>
              <h2>Loading server-scoped KPI metrics…</h2>
              <p>
                Querying authoritative deterministic observations and statuses
                for your session scope.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* State 6: Unauthorized / 403 SCOPE_DENIED (TL-UI-020 Access Denied) */}
      {loadState.status === "unauthorized" && (
        <section
          className="surface kpi-unauthorized-surface"
          role="alert"
          data-testid="kpi-unauthorized-banner"
        >
          <div className="api-error-header">
            <Icon name="lock" />
            <strong>
              Access Denied (TL-UI-020) · {loadState.error.code} (HTTP{" "}
              {loadState.error.status})
            </strong>
          </div>
          <p>{loadState.error.message}</p>
          <p className="kpi-muted-note">
            Backend Role + Scope + Permission enforcement denied this request
            without exposing out-of-scope Team or Member records.
          </p>
          <div className="toolbar-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleResetTeamScope}
              data-testid="kpi-reset-scope-button"
            >
              Return to Authorized Scope
            </button>
          </div>
        </section>
      )}

      {/* State 7: API Error (No mock data fallback) */}
      {loadState.status === "error" && (
        <section
          className="api-error-banner"
          role="alert"
          data-testid="kpi-api-error-banner"
        >
          <div className="api-error-header">
            <Icon name="error" />
            <strong>
              {loadState.error.code} (HTTP {loadState.error.status})
            </strong>
          </div>
          <p>{loadState.error.message}</p>
          {loadState.error.traceId && (
            <p>
              Correlation Trace ID: <code>{loadState.error.traceId}</code>
            </p>
          )}
          <div className="toolbar-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => void loadKpis()}
              data-testid="kpi-retry-button"
            >
              Retry KPI Fetch
            </button>
          </div>
        </section>
      )}

      {/* Ready States: Populated / Empty / NO_DATA / STALE */}
      {loadState.status === "ready" && (
        <>
          {/* Summary KPI Breakdown Cards */}
          <section
            className="kpi-stat-grid"
            aria-label="KPI status summary breakdown"
          >
            <article className="kpi-stat-card kpi-stat-on-track">
              <span className="detail-label">On Track</span>
              <strong>{loadState.data.statusBreakdown.ON_TRACK}</strong>
              <small>Target satisfied</small>
            </article>
            <article className="kpi-stat-card kpi-stat-warning">
              <span className="detail-label">Warning</span>
              <strong>{loadState.data.statusBreakdown.WARNING}</strong>
              <small>Warning boundary crossed</small>
            </article>
            <article className="kpi-stat-card kpi-stat-critical">
              <span className="detail-label">Critical</span>
              <strong>{loadState.data.statusBreakdown.CRITICAL}</strong>
              <small>Critical threshold crossed</small>
            </article>
            <article className="kpi-stat-card kpi-stat-neutral">
              <span className="detail-label">No Data / Stale</span>
              <strong>
                {loadState.data.statusBreakdown.NO_DATA +
                  loadState.data.statusBreakdown.STALE}
              </strong>
              <small>
                {loadState.data.statusBreakdown.NO_DATA} NO_DATA ·{" "}
                {loadState.data.statusBreakdown.STALE} STALE
              </small>
            </article>
            <article className="kpi-stat-card">
              <span className="detail-label">Active Breaches</span>
              <strong>{totalActiveBreaches}</strong>
              <small>Immutable KPIBreach events</small>
            </article>
          </section>

          {/* State 4: Explicit NO_DATA Callout */}
          {hasNoDataItems && (
            <div
              className="kpi-neutral-callout"
              role="status"
              data-testid="kpi-nodata-callout"
            >
              <Icon name="clock" />
              <div>
                <strong>
                  Missing / Unaccepted Input Detected (`NO_DATA`)
                </strong>
                <p>
                  One or more KPIs have <code>NO_DATA</code> because required
                  active source batches are unavailable. Values are never
                  fabricated as <code>0.00</code>, and <code>NO_DATA</code> is
                  never classified as poor business performance.
                </p>
              </div>
            </div>
          )}

          {/* State 5: Explicit STALE Callout */}
          {hasStaleItems && (
            <div
              className="kpi-neutral-callout"
              role="status"
              data-testid="kpi-stale-callout"
            >
              <Icon name="warning" />
              <div>
                <strong>
                  Outdated Source Freshness Window Detected (`STALE`)
                </strong>
                <p>
                  One or more KPIs are marked <code>STALE</code> because the
                  latest ingestion batch fell outside the target freshness window.
                  Escalate source ingestion rather than treating stale data as a
                  target miss (`TL-F-023`).
                </p>
              </div>
            </div>
          )}

          {/* State 2: Empty State (No fabricated KPIs) */}
          {displayedItems.length === 0 ? (
            <section
              className="surface kpi-empty-box"
              data-testid={
                activeTab === "me"
                  ? "kpi-my-performance-empty"
                  : "kpi-empty-state"
              }
            >
              <Icon name="kpis" />
              <div>
                <h2>
                  {activeTab === "me"
                    ? "No Personal KPI Assignments Found"
                    : "No Active KPI Assignments in This Scope"}
                </h2>
                <p>
                  {activeTab === "me"
                    ? "Your account has zero directly assigned personal KPIs. Team KPIs remain separated and are never rolled up into My Performance (NUW-D-017)."
                    : "No active KPI assignments match your current server-derived scope filter. Missing assignments never fabricate placeholder metrics."}
                </p>
              </div>
            </section>
          ) : (
            /* State 3: Populated KPI Table & Cards */
            <section className="surface" data-testid="kpi-populated-list">
              <div className="surface-toolbar">
                <div>
                  <h2>
                    {activeTab === "me"
                      ? "My Direct KPI Assignments (Read-Only)"
                      : "Authorized KPI Assignments & Deterministic Statuses"}
                  </h2>
                  <p>
                    Click any KPI row to inspect formula version, effective-dated
                    target history, input provenance, and advisory AI
                    explanation.
                  </p>
                </div>
                <span className="count-label">
                  {displayedItems.length} KPI
                  {displayedItems.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="kpi-table-scroll">
                <table className="kpi-table">
                  <thead>
                    <tr>
                      <th>KPI & Scope</th>
                      <th>Current Value</th>
                      <th>Target</th>
                      <th>Status</th>
                      <th>Data Freshness</th>
                      <th>Last Evaluated</th>
                      <th>Breaches</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayedItems.map((item) => (
                      <tr
                        key={item.assignmentId}
                        data-testid={`kpi-row-${item.assignmentId}`}
                      >
                        <td>
                          <strong>{item.kpiName}</strong>
                          <div className="kpi-row-meta">
                            <code>{item.kpiCode}</code> ·{" "}
                            <span>{item.targetScopeLabel}</span>
                          </div>
                        </td>
                        <td>
                          <strong
                            title={
                              item.currentValue
                                ? `Exact NUMERIC(20,6): ${item.currentValue}`
                                : "Unavailable / non-numeric outcome"
                            }
                          >
                            {formatKpiDisplayValue(
                              item.currentValue,
                              item.unit,
                            )}
                          </strong>
                        </td>
                        <td>
                          {formatKpiDisplayValue(
                            item.targetValue,
                            item.thresholdMode === "PERCENTAGE"
                              ? "%"
                              : item.unit,
                          )}
                        </td>
                        <td>
                          <KpiStatusBadge
                            statusCode={item.statusCode}
                            calculationOutcome={item.calculationOutcome}
                          />
                        </td>
                        <td>
                          <code>{item.dataFreshness}</code>
                        </td>
                        <td>
                          {item.lastEvaluatedAt
                            ? new Date(item.lastEvaluatedAt).toLocaleString(
                                undefined,
                                { dateStyle: "medium", timeStyle: "short" },
                              )
                            : "—"}
                        </td>
                        <td>
                          {item.activeBreachCount > 0 ? (
                            <span className="kpi-breach-count">
                              {item.activeBreachCount}
                            </span>
                          ) : (
                            <span>0</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="secondary-button kpi-inspect-btn"
                            onClick={() => setSelectedItem(item)}
                            data-testid={`kpi-inspect-${item.assignmentId}`}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Gated Demo 09 Admin / Super Admin Evaluation Trigger (NEVER rendered for TEAM_LEADER or MEMBER) */}
          {canTriggerEvaluation && (
            <section
              className="surface kpi-eval-trigger-surface"
              data-testid="kpi-admin-evaluation-trigger"
            >
              <div className="surface-toolbar">
                <div>
                  <h2>Run Deterministic KPI Evaluation (Admin / Super Admin)</h2>
                  <p>
                    Executes server-side AST formula calculation from persisted
                    active semantic inputs using explicit effective-dated target
                    coverage.
                  </p>
                </div>
                <span className="status-pill tone-ready">
                  ADMINISTER Permitted
                </span>
              </div>

              <form
                className="kpi-eval-form"
                onSubmit={(e) => void handleRunEvaluation(e)}
              >
                <div className="kpi-eval-grid">
                  <label className="kpi-field">
                    <span>Assignment ID</span>
                    <input
                      type="text"
                      className="kpi-input"
                      value={evalAssignmentId}
                      onChange={(e) => setEvalAssignmentId(e.target.value)}
                      placeholder="KPIAssignment UUID"
                      required
                      data-testid="kpi-eval-assignment-input"
                    />
                  </label>

                  <label className="kpi-field">
                    <span>Period Type</span>
                    <select
                      className="kpi-input"
                      value={evalPeriodType}
                      onChange={(e) =>
                        setEvalPeriodType(e.target.value as KpiPeriodTypeCode)
                      }
                      data-testid="kpi-eval-period-type"
                    >
                      <option value="DAILY">DAILY</option>
                      <option value="WEEKLY">WEEKLY</option>
                      <option value="MONTHLY">MONTHLY</option>
                    </select>
                  </label>

                  <label className="kpi-field">
                    <span>Period Start (ISO UTC)</span>
                    <input
                      type="text"
                      className="kpi-input"
                      value={evalPeriodStart}
                      onChange={(e) => setEvalPeriodStart(e.target.value)}
                      required
                      data-testid="kpi-eval-period-start"
                    />
                  </label>

                  <label className="kpi-field">
                    <span>Period End (ISO UTC)</span>
                    <input
                      type="text"
                      className="kpi-input"
                      value={evalPeriodEnd}
                      onChange={(e) => setEvalPeriodEnd(e.target.value)}
                      required
                      data-testid="kpi-eval-period-end"
                    />
                  </label>
                </div>

                <div className="toolbar-actions">
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={isEvaluating || !evalAssignmentId.trim()}
                    data-testid="kpi-eval-submit-button"
                  >
                    {isEvaluating
                      ? "Evaluating deterministically…"
                      : "Trigger Deterministic Evaluation"}
                  </button>
                </div>
              </form>

              {evalOutcome.status === "error" && (
                <div className="api-error-banner" role="alert">
                  <div className="api-error-header">
                    <Icon name="error" />
                    <strong>
                      {evalOutcome.error.code} (HTTP {evalOutcome.error.status})
                    </strong>
                  </div>
                  <p>{evalOutcome.error.message}</p>
                </div>
              )}

              {evalOutcome.status === "success" && (
                <div
                  className="kpi-eval-result-box"
                  data-testid="kpi-eval-result-box"
                >
                  <strong>
                    Evaluation Run Recorded ({evalOutcome.result.run.runId})
                  </strong>
                  <p>
                    Outcome:{" "}
                    <code>
                      {evalOutcome.result.observation.calculationOutcome}
                    </code>{" "}
                    · Value:{" "}
                    <strong>
                      {formatKpiDisplayValue(
                        evalOutcome.result.observation.evaluatedValue,
                        evalOutcome.result.observation.unit,
                      )}
                    </strong>{" "}
                    · Replay:{" "}
                    <code>
                      {evalOutcome.result.run.isIdempotentReplay ? "YES" : "NO"}
                    </code>{" "}
                    · Breach Created:{" "}
                    <code>
                      {evalOutcome.result.breachCreated ? "YES" : "NO"}
                    </code>
                  </p>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Detail Drill-Down Drawer (TL-UI-004 + TL-UI-016 Advisory AI) */}
      {selectedItem && (
        <KpiDetailDrawer
          selectedItem={selectedItem}
          tenantLifecycleState={actor.tenantLifecycleState ?? "ACTIVE"}
          onClose={() => setSelectedItem(null)}
        />
      )}
    </div>
  );
}
