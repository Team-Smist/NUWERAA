import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";
import {
  KPI_DECIMAL_PRECISION,
  type AiInsightResponseDto,
  type KpiAssignmentHistoryResponseDto,
  type KpiObservationDetailDto,
  type KpiSummaryItemDto,
  type TenantLifecycleState,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  fetchKpiAssignmentHistory,
  requestKpiAiExplanation,
  type ParsedApiError,
} from "../api";
import { Icon } from "./Icons";
import { KpiStatusBadge } from "./KpiStatusBadge";

export function formatKpiDisplayValue(
  decimalString: string | null | undefined,
  unit?: string,
): string {
  if (decimalString === null || decimalString === undefined) {
    return "—";
  }
  const num = Number(decimalString);
  if (!Number.isFinite(num)) {
    return "—";
  }
  const formatted = num.toLocaleString(undefined, {
    minimumFractionDigits: KPI_DECIMAL_PRECISION.defaultDisplayDecimals,
    maximumFractionDigits: KPI_DECIMAL_PRECISION.defaultDisplayDecimals,
  });
  return unit ? `${formatted} ${unit}` : formatted;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatDateRange(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
): string {
  if (!startIso) return "—";
  const startLabel = new Date(startIso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  if (!endIso) return `${startLabel} – Open-ended`;
  const endLabel = new Date(endIso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  return `${startLabel} – ${endLabel}`;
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

export function KpiDetailDrawer({
  selectedItem,
  tenantLifecycleState,
  onClose,
}: {
  readonly selectedItem: KpiSummaryItemDto;
  readonly tenantLifecycleState: TenantLifecycleState;
  readonly onClose: () => void;
}): JSX.Element {
  const [historyState, setHistoryState] = useState<
    | { readonly status: "loading" }
    | { readonly status: "error"; readonly error: ParsedApiError }
    | { readonly status: "ready"; readonly data: KpiAssignmentHistoryResponseDto }
  >({ status: "loading" });

  const [selectedObsIndex, setSelectedObsIndex] = useState<number>(0);

  const [aiState, setAiState] = useState<
    | { readonly status: "idle" }
    | { readonly status: "loading" }
    | { readonly status: "error"; readonly error: ParsedApiError }
    | { readonly status: "ready"; readonly data: AiInsightResponseDto }
  >({ status: "idle" });

  const loadHistory = useCallback(async (): Promise<void> => {
    setHistoryState({ status: "loading" });
    setAiState({ status: "idle" });
    setSelectedObsIndex(0);
    try {
      const data = await fetchKpiAssignmentHistory(
        undefined,
        selectedItem.assignmentId,
      );
      setHistoryState({ status: "ready", data });
    } catch (err: unknown) {
      setHistoryState({
        status: "error",
        error: toParsedError(
          err,
          "Unable to load KPI observation and evaluation history.",
        ),
      });
    }
  }, [selectedItem.assignmentId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const activeObservation: KpiObservationDetailDto | null =
    historyState.status === "ready"
      ? (historyState.data.observations[selectedObsIndex] ??
        historyState.data.observations[0] ??
        null)
      : null;

  const isSuspended = tenantLifecycleState === "SUSPENDED";
  const canRequestAi =
    !isSuspended &&
    activeObservation !== null &&
    typeof activeObservation.observationId === "string" &&
    activeObservation.observationId.length > 0;

  async function handleExplainClick(): Promise<void> {
    if (!canRequestAi || !activeObservation?.observationId) return;
    setAiState({ status: "loading" });
    try {
      const data = await requestKpiAiExplanation(
        undefined,
        activeObservation.observationId,
      );
      setAiState({ status: "ready", data });
    } catch (err: unknown) {
      setAiState({
        status: "error",
        error: toParsedError(err, "Unable to generate advisory AI explanation."),
      });
    }
  }

  return (
    <div
      className="kpi-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kpi-drawer-title"
      data-testid="kpi-detail-drawer"
    >
      <div className="kpi-drawer-panel">
        <div className="kpi-drawer-header">
          <div>
            <p className="eyebrow">
              DEMO 09 · DETERMINISTIC KPI DETAIL (READ-ONLY)
            </p>
            <h2 id="kpi-drawer-title">
              {selectedItem.kpiName}{" "}
              <code className="kpi-code-chip">{selectedItem.kpiCode}</code>
            </h2>
            <p className="kpi-drawer-subtitle">
              Scope: <strong>{selectedItem.targetScopeLabel}</strong> · Unit:{" "}
              <code>{selectedItem.unit || "unitless"}</code>
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close KPI detail drawer"
            onClick={onClose}
            data-testid="close-kpi-drawer-button"
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="kpi-drawer-body">
          {historyState.status === "loading" && (
            <div
              className="loading-pulse-row kpi-drawer-loading"
              aria-busy="true"
              data-testid="kpi-history-loading"
            >
              <Icon name="clock" />
              <div>
                <strong>Loading deterministic KPI history…</strong>
                <p>
                  Fetching versioned formulas, effective targets, observations,
                  and evaluation run provenance.
                </p>
              </div>
            </div>
          )}

          {historyState.status === "error" && (
            <div
              className="api-error-banner"
              role="alert"
              data-testid="kpi-history-error"
            >
              <div className="api-error-header">
                <Icon name="error" />
                <strong>
                  {historyState.error.code} (HTTP {historyState.error.status})
                </strong>
              </div>
              <p>{historyState.error.message}</p>
              {historyState.error.traceId && (
                <p>
                  Trace ID: <code>{historyState.error.traceId}</code>
                </p>
              )}
              <button
                type="button"
                className="secondary-button"
                onClick={() => void loadHistory()}
              >
                Retry history load
              </button>
            </div>
          )}

          {historyState.status === "ready" && (
            <div className="content-stack">
              {activeObservation ? (
                <>
                  <section className="kpi-detail-section">
                    <div className="kpi-section-head">
                      <h3>Latest Selected Observation & Target</h3>
                      <KpiStatusBadge
                        statusCode={activeObservation.statusOutcome}
                        calculationOutcome={
                          activeObservation.calculationOutcome
                        }
                      />
                    </div>

                    {(activeObservation.statusOutcome === "NO_DATA" ||
                      activeObservation.statusOutcome === "STALE" ||
                      activeObservation.calculationOutcome ===
                        "PROCESSING_ERROR") && (
                      <div
                        className="kpi-neutral-callout"
                        data-testid="kpi-detail-nonperformance-notice"
                      >
                        <Icon name="clock" />
                        <div>
                          <strong>
                            {activeObservation.calculationOutcome ===
                            "PROCESSING_ERROR"
                              ? "Deterministic Processing Error (No Breach)"
                              : activeObservation.statusOutcome === "STALE"
                                ? "Stale Source Input Window (Not Poor Performance)"
                                : "No Accepted Observation Input (NO_DATA)"}
                          </strong>
                          <p>
                            {activeObservation.failureReason ??
                              "Missing, outdated, or failed inputs never fabricate 0.00 and never create target breaches."}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="actor-detail-grid">
                      <div className="detail-tile">
                        <span className="detail-label">Evaluated Value</span>
                        <strong
                          title={
                            activeObservation.evaluatedValue
                              ? `Exact NUMERIC(20,6): ${activeObservation.evaluatedValue}`
                              : "No numeric observation value"
                          }
                        >
                          {formatKpiDisplayValue(
                            activeObservation.evaluatedValue,
                            activeObservation.unit,
                          )}
                        </strong>
                        <small>
                          Outcome:{" "}
                          <code>{activeObservation.calculationOutcome}</code>
                          {activeObservation.evaluatedValue
                            ? ` (${activeObservation.evaluatedValue})`
                            : ""}
                        </small>
                      </div>

                      <div className="detail-tile">
                        <span className="detail-label">Effective Target</span>
                        <strong>
                          {formatKpiDisplayValue(
                            activeObservation.targetValue,
                            activeObservation.thresholdMode === "PERCENTAGE"
                              ? "%"
                              : activeObservation.unit,
                          )}
                        </strong>
                        <small>
                          Warning:{" "}
                          <code>
                            {activeObservation.warningThreshold ?? "—"}
                          </code>{" "}
                          · Critical:{" "}
                          <code>
                            {activeObservation.criticalThreshold ?? "—"}
                          </code>{" "}
                          ({activeObservation.thresholdMode},{" "}
                          {activeObservation.inclusive
                            ? "inclusive"
                            : "exclusive"}
                          )
                        </small>
                      </div>

                      <div className="detail-tile">
                        <span className="detail-label">
                          Formula DSL & Version
                        </span>
                        <code>{activeObservation.formulaDsl || "N/A"}</code>
                        <small>
                          Def Ver:{" "}
                          <code>
                            v{activeObservation.versionNo ?? "?"} (
                            {activeObservation.definitionVersionId || "—"})
                          </code>{" "}
                          · Target Ver:{" "}
                          <code>v{activeObservation.targetVersionNo ?? "?"}</code>
                        </small>
                      </div>

                      <div className="detail-tile">
                        <span className="detail-label">
                          Freshness & Effective Dates
                        </span>
                        <strong>{activeObservation.dataFreshness}</strong>
                        <small>
                          Target Window:{" "}
                          {formatDateRange(
                            activeObservation.effectiveFrom,
                            activeObservation.effectiveTo,
                          )}
                          <br />
                          Calculated:{" "}
                          {formatDateTime(activeObservation.calculatedAt)} ·
                          Evaluated:{" "}
                          {formatDateTime(activeObservation.evaluatedAt)}
                          {activeObservation.isIdempotentReplay && (
                            <>
                              {" "}
                              · <code>Idempotent Replay</code>
                            </>
                          )}
                        </small>
                      </div>
                    </div>

                    {activeObservation.semanticProvenance && (
                      <div className="kpi-provenance-box">
                        <span className="detail-label">
                          D-05 Semantic Input Provenance
                        </span>
                        <p>
                          Accepted Batches:{" "}
                          <code>
                            {activeObservation.semanticProvenance
                              .acceptedBatchIds.length > 0
                              ? activeObservation.semanticProvenance.acceptedBatchIds.join(
                                  ", ",
                                )
                              : "None"}
                          </code>{" "}
                          · Mapping Versions:{" "}
                          <code>
                            {activeObservation.semanticProvenance
                              .mappingVersionIds.length > 0
                              ? activeObservation.semanticProvenance.mappingVersionIds.join(
                                  ", ",
                                )
                              : "None"}
                          </code>{" "}
                          · Data Sources:{" "}
                          <code>
                            {activeObservation.semanticProvenance.dataSourceIds
                              .length > 0
                              ? activeObservation.semanticProvenance.dataSourceIds.join(
                                  ", ",
                                )
                              : "None"}
                          </code>
                        </p>
                      </div>
                    )}
                  </section>

                  {/* Advisory AI Explanation Panel (TL-UI-016 / D-049 / D-033) */}
                  <section
                    className="kpi-ai-panel"
                    data-testid="kpi-ai-explanation-panel"
                  >
                    <div className="kpi-section-head">
                      <div>
                        <span className="kpi-ai-badge">
                          ADVISORY AI HYPOTHESIS (D-049) · DOES NOT ALTER KPI TRUTH
                        </span>
                        <h3>Observation Explanation</h3>
                      </div>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={!canRequestAi || aiState.status === "loading"}
                        onClick={() => void handleExplainClick()}
                        data-testid="request-ai-explanation-button"
                      >
                        <Icon name="health" />
                        <span>
                          {aiState.status === "loading"
                            ? "Analyzing…"
                            : "Explain Observation"}
                        </span>
                      </button>
                    </div>

                    {isSuspended && (
                      <p className="kpi-muted-note" data-testid="kpi-ai-d033-disabled">
                        Advisory AI requests are blocked while tenant lifecycle
                        state is <code>SUSPENDED</code> (D-033).
                      </p>
                    )}

                    {!isSuspended && !activeObservation.observationId && (
                      <p className="kpi-muted-note">
                        No persisted observation row exists yet for this period
                        (<code>NO_DATA</code> / <code>STALE</code>); resolve
                        upstream data ingestion before requesting AI context.
                      </p>
                    )}

                    {aiState.status === "error" && (
                      <div className="api-error-banner" role="alert">
                        <div className="api-error-header">
                          <Icon name="error" />
                          <strong>{aiState.error.code}</strong>
                        </div>
                        <p>{aiState.error.message}</p>
                      </div>
                    )}

                    {aiState.status === "ready" && (
                      <div
                        className="kpi-ai-output"
                        data-testid="kpi-ai-explanation-output"
                      >
                        <p className="kpi-ai-summary">{aiState.data.summary}</p>
                        {aiState.data.highlights &&
                          aiState.data.highlights.length > 0 && (
                            <ul className="kpi-ai-list">
                              {aiState.data.highlights.map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          )}
                        <div className="kpi-ai-meta">
                          <span>
                            Model: <code>{aiState.data.providerModel}</code> ·
                            Prompt: <code>{aiState.data.promptVersion}</code>
                            {aiState.data.isFallback
                              ? " · Deterministic Fallback"
                              : ""}
                          </span>
                          {aiState.data.limitations.length > 0 && (
                            <small>
                              Limitations: {aiState.data.limitations.join(" ")}
                            </small>
                          )}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Historical Periods / Observations */}
                  {historyState.data.observations.length > 0 && (
                    <section className="kpi-detail-section">
                      <h3>Period Observations History</h3>
                      <div className="kpi-table-scroll">
                        <table className="kpi-table">
                          <thead>
                            <tr>
                              <th>Period</th>
                              <th>Value</th>
                              <th>Status</th>
                              <th>Outcome</th>
                              <th>Breaches</th>
                            </tr>
                          </thead>
                          <tbody>
                            {historyState.data.observations.map((obs, idx) => (
                              <tr
                                key={obs.observationId ?? `${obs.periodStart}-${idx}`}
                                className={
                                  idx === selectedObsIndex
                                    ? "kpi-table-row-selected"
                                    : ""
                                }
                                onClick={() => {
                                  setSelectedObsIndex(idx);
                                  setAiState({ status: "idle" });
                                }}
                              >
                                <td>
                                  {formatDateRange(obs.periodStart, obs.periodEnd)}
                                  <br />
                                  <small>{obs.periodType}</small>
                                </td>
                                <td>
                                  <strong>
                                    {formatKpiDisplayValue(
                                      obs.evaluatedValue,
                                      obs.unit,
                                    )}
                                  </strong>
                                </td>
                                <td>
                                  <KpiStatusBadge
                                    statusCode={obs.statusOutcome}
                                    calculationOutcome={obs.calculationOutcome}
                                  />
                                </td>
                                <td>
                                  <code>{obs.calculationOutcome}</code>
                                </td>
                                <td>
                                  {obs.breaches.length > 0
                                    ? obs.breaches
                                        .map((b) => b.breachType)
                                        .join(", ")
                                    : "None"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <div className="kpi-empty-box" data-testid="kpi-history-empty">
                  <Icon name="clock" />
                  <div>
                    <strong>No historical observations recorded yet</strong>
                    <p>
                      This assignment is active, but no deterministic
                      evaluation runs have persisted observations yet.
                    </p>
                  </div>
                </div>
              )}

              {/* Audit Evaluation Run Log */}
              <section className="kpi-detail-section">
                <h3>Reproducible Evaluation Runs (Audit Trail)</h3>
                {historyState.data.evaluationRuns.length === 0 ? (
                  <p className="kpi-muted-note">
                    No evaluation runs logged for this assignment yet.
                  </p>
                ) : (
                  <div className="kpi-table-scroll">
                    <table className="kpi-table">
                      <thead>
                        <tr>
                          <th>Timestamp</th>
                          <th>Def / Target</th>
                          <th>Value</th>
                          <th>Outcome</th>
                          <th>Replay</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historyState.data.evaluationRuns.map((run) => (
                          <tr key={run.runId}>
                            <td>{formatDateTime(run.timestamp)}</td>
                            <td>
                              <code>v{run.versionNo ?? "?"}</code> /{" "}
                              <code>tgt v{run.targetVersionNo ?? "?"}</code>
                            </td>
                            <td>
                              {formatKpiDisplayValue(
                                run.evaluatedValue,
                                selectedItem.unit,
                              )}
                            </td>
                            <td>
                              <KpiStatusBadge
                                statusCode={run.statusOutcome}
                                calculationOutcome={run.calculationOutcome}
                              />
                              {run.failureReason && (
                                <small className="kpi-run-reason">
                                  {run.failureReason}
                                </small>
                              )}
                            </td>
                            <td>
                              <code>
                                {run.isIdempotentReplay ? "REPLAY" : "FRESH"}
                              </code>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
