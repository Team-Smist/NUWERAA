import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, JSX } from "react";
import {
  acknowledgeCustomerAlert,
  addCustomerAlertComment,
  addCustomerAlertEvidence,
  downloadCustomerExportJob,
  exportCustomerAlerts,
  fetchAlertAuditEvents,
  fetchCustomerAlerts,
  fetchCustomerAlertSummary,
  fetchCustomerAuditEvents,
  fetchCustomerExportJobs,
  fetchCustomerNotifications,
  fetchRootCauseCategories,
  markCustomerNotificationRead,
  resolveCustomerAlert,
  upsertCustomerAlertFollowUp,
  upsertCustomerAlertRootCause,
  type AlertAuditEventView,
  type AlertItemView,
  type AlertSummaryView,
  type CustomerExportJobView,
  type CustomerNotificationView,
  type CustomerSessionView,
  type FollowUpStatus,
  type RootCauseCategoryView,
} from "../api";
import { hasPermission, isTenantSuspended } from "../navigation";
import { Icon } from "./Icons";

function formatUtc(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function stateTone(state: AlertItemView["lifecycleState"]): string {
  switch (state) {
    case "OPEN":
      return "tone-unavailable";
    case "ACKNOWLEDGED":
      return "tone-degraded";
    case "RESOLVED":
      return "tone-ready";
    default:
      return "tone-neutral";
  }
}

export function AlertsWorkspacePanel({
  session,
}: {
  readonly session: CustomerSessionView;
}): JSX.Element {
  const { actor } = session;
  const suspended = isTenantSuspended(actor);
  const canUpdate = hasPermission(actor.permissionCodes, "UPDATE") && !suspended;
  const canResolve = canUpdate && actor.role !== "MEMBER";
  const canExport = hasPermission(actor.permissionCodes, "EXPORT") && !suspended;

  const [alerts, setAlerts] = useState<AlertItemView[]>([]);
  const [summary, setSummary] = useState<AlertSummaryView | null>(null);
  const [totalAlerts, setTotalAlerts] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const pageSize = 10;
  const [stateFilter, setStateFilter] = useState<string>("");
  const [breachFilter, setBreachFilter] = useState<string>("");
  const [categories, setCategories] = useState<RootCauseCategoryView[]>([]);
  const [notifications, setNotifications] = useState<CustomerNotificationView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [auditEvents, setAuditEvents] = useState<AlertAuditEventView[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [followUpStatus, setFollowUpStatus] = useState<FollowUpStatus>("IN_PROGRESS");
  const [followUpSummary, setFollowUpSummary] = useState<string>("");
  const [rootCauseCategory, setRootCauseCategory] = useState<string>("Process delay");
  const [rootCauseNote, setRootCauseNote] = useState<string>("");
  const [resolutionReason, setResolutionReason] = useState<string>("");
  const [commentBody, setCommentBody] = useState<string>("");
  const [evidenceFileName, setEvidenceFileName] = useState<string>("");
  const [evidenceMediaType, setEvidenceMediaType] = useState<string>("application/pdf");
  const [evidenceSummary, setEvidenceSummary] = useState<string>("");
  const [exportJobs, setExportJobs] = useState<CustomerExportJobView[]>([]);
  const [auditExplorerItems, setAuditExplorerItems] = useState<AlertAuditEventView[]>([]);
  const [auditExplorerTotal, setAuditExplorerTotal] = useState<number>(0);
  const [auditExplorerPage, setAuditExplorerPage] = useState<number>(1);
  const [auditExplorerLoading, setAuditExplorerLoading] = useState<boolean>(false);
  const [auditExplorerError, setAuditExplorerError] = useState<string | null>(null);
  const [auditOutcomeFilter, setAuditOutcomeFilter] = useState<string>("");
  const [auditResourceFilter, setAuditResourceFilter] = useState<string>("");
  const [auditActionFilter, setAuditActionFilter] = useState<string>("");

  const selectedAlert = useMemo(
    () => alerts.find((a) => a.id === selectedId) ?? alerts[0] ?? null,
    [alerts, selectedId],
  );

  const loadWorkspace = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [alertPage, summaryData, categoryRows, notifRows, jobRows] = await Promise.all([
        fetchCustomerAlerts({
          state: stateFilter || undefined,
          breachType: breachFilter || undefined,
          page,
          pageSize,
        }),
        fetchCustomerAlertSummary(),
        fetchRootCauseCategories(),
        fetchCustomerNotifications(),
        canExport ? fetchCustomerExportJobs().catch(() => []) : Promise.resolve([]),
      ]);
      const alertRows = alertPage.items;
      setAlerts(alertRows);
      setSummary(summaryData);
      setTotalAlerts(alertPage.total);
      setCategories(categoryRows);
      setNotifications(notifRows);
      setExportJobs(jobRows);
      if (alertRows.length > 0) {
        setSelectedId((prev) =>
          prev && alertRows.some((a) => a.id === prev) ? prev : alertRows[0].id,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load alerts.");
    } finally {
      setLoading(false);
    }
  }, [stateFilter, breachFilter, page]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const loadAuditExplorer = useCallback(async (): Promise<void> => {
    setAuditExplorerLoading(true);
    setAuditExplorerError(null);
    try {
      const res = await fetchCustomerAuditEvents({
        outcome: auditOutcomeFilter || undefined,
        resourceType: auditResourceFilter || undefined,
        action: auditActionFilter.trim() || undefined,
        page: auditExplorerPage,
        pageSize: 10,
      });
      setAuditExplorerItems(res.items);
      setAuditExplorerTotal(res.total);
    } catch (err: unknown) {
      setAuditExplorerError(
        err instanceof Error ? err.message : "Unable to load scoped audit events.",
      );
      setAuditExplorerItems([]);
    } finally {
      setAuditExplorerLoading(false);
    }
  }, [auditOutcomeFilter, auditResourceFilter, auditActionFilter, auditExplorerPage]);

  useEffect(() => {
    void loadAuditExplorer();
  }, [loadAuditExplorer]);

  useEffect(() => {
    if (!canExport) return;
    const hasPending = exportJobs.some(
      (j) => j.status === "QUEUED" || j.status === "PROCESSING",
    );
    if (!hasPending) return;
    const timer = setInterval(() => {
      void fetchCustomerExportJobs()
        .then((rows) => setExportJobs(rows))
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [canExport, exportJobs]);

  useEffect(() => {
    if (!selectedAlert) {
      setAuditEvents([]);
      return;
    }
    setFollowUpStatus(selectedAlert.followUp?.status ?? "NOT_STARTED");
    setFollowUpSummary(selectedAlert.followUp?.summary ?? "");
    setRootCauseCategory(
      selectedAlert.rootCause?.category ??
        categories[0]?.name ??
        "Process delay",
    );
    setRootCauseNote(selectedAlert.rootCause?.note ?? "");
    setResolutionReason(selectedAlert.resolutionReason ?? "");

    let cancelled = false;
    void fetchAlertAuditEvents(selectedAlert.id)
      .then((rows) => {
        if (!cancelled) setAuditEvents(rows);
      })
      .catch(() => {
        if (!cancelled) setAuditEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAlert, categories]);

  function replaceAlert(updated: AlertItemView): void {
    setAlerts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setSelectedId(updated.id);
    void fetchCustomerAlertSummary().then(setSummary).catch(() => undefined);
    void fetchAlertAuditEvents(updated.id)
      .then(setAuditEvents)
      .catch(() => undefined);
  }

  async function handleAcknowledge(): Promise<void> {
    if (!selectedAlert) return;
    setBusyAction("acknowledge");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await acknowledgeCustomerAlert(selectedAlert.id);
      replaceAlert(updated);
      setStatusMsg("Alert acknowledged and AuditEvent recorded.");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Acknowledgement failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveFollowUp(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedAlert) return;
    setBusyAction("followUp");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await upsertCustomerAlertFollowUp(selectedAlert.id, {
        status: followUpStatus,
        summary: followUpSummary,
      });
      replaceAlert(updated);
      setStatusMsg(`Follow-up saved (${updated.followUp?.status ?? followUpStatus}).`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to save follow-up.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveRootCause(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedAlert) return;
    setBusyAction("rootCause");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const matchedCat = categories.find((c) => c.name === rootCauseCategory);
      const updated = await upsertCustomerAlertRootCause(selectedAlert.id, {
        categoryId: matchedCat?.id ?? null,
        categoryName: rootCauseCategory,
        note: rootCauseNote,
      });
      replaceAlert(updated);
      setStatusMsg("Root cause record saved.");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to save root cause.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResolve(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedAlert) return;
    setBusyAction("resolve");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await resolveCustomerAlert(selectedAlert.id, resolutionReason);
      replaceAlert(updated);
      setStatusMsg("Alert resolved and AuditEvent recorded.");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Resolution failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddComment(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedAlert) return;
    setBusyAction("comment");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await addCustomerAlertComment(selectedAlert.id, {
        body: commentBody,
      });
      replaceAlert(updated);
      setCommentBody("");
      setStatusMsg("Comment added and AuditEvent recorded.");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to add comment.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddEvidence(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedAlert) return;
    setBusyAction("evidence");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await addCustomerAlertEvidence(selectedAlert.id, {
        fileName: evidenceFileName,
        mediaType: evidenceMediaType,
        summary: evidenceSummary,
      });
      replaceAlert(updated);
      setEvidenceFileName("");
      setEvidenceSummary("");
      setStatusMsg("Evidence metadata recorded (scan: PENDING).");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to attach evidence.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleExport(format: "CSV" | "PDF"): Promise<void> {
    setBusyAction(`export-${format}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await exportCustomerAlerts(format);
      if (res.mode === "SYNC" && format === "CSV" && res.csvContent) {
        const blob = new Blob([res.csvContent], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = res.filename ?? "nuweraa-alerts.csv";
        link.click();
        URL.revokeObjectURL(url);
        setStatusMsg(`Exported ${res.rowCount} scoped alert(s) to CSV (15m link expiry).`);
      } else if (res.mode === "SYNC" && format === "PDF" && res.pdfBase64) {
        const bin = atob(res.pdfBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = res.filename ?? "nuweraa-alerts.pdf";
        link.click();
        URL.revokeObjectURL(url);
        setStatusMsg(`Exported ${res.rowCount} scoped alert(s) to PDF (15m link expiry).`);
      } else {
        setStatusMsg(`Large ${format} export queued (${res.rowCount} rows, job ${res.jobId}).`);
      }
      if (canExport) {
        const refreshedJobs = await fetchCustomerExportJobs().catch(() => []);
        setExportJobs(refreshedJobs);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadExportJob(jobId: string): Promise<void> {
    setBusyAction(`download-${jobId}`);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const { blob, filename } = await downloadCustomerExportJob(jobId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Downloaded ${filename} via governed ExportJob endpoint.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Export download failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleMarkRead(notificationId: string): Promise<void> {
    try {
      const res = await markCustomerNotificationRead(notificationId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === res.id ? { ...n, readAt: res.readAt } : n)),
      );
    } catch {
      // Ignore transient read mark failure
    }
  }

  const followUpCompleted =
    !selectedAlert?.followUpRequired ||
    selectedAlert.followUp?.status === "COMPLETED";

  return (
    <div className="content-stack" data-testid="alerts-workspace">
      <section className="surface">
        <div className="surface-toolbar">
          <div className="toolbar-title-group">
            <span className="section-icon-box">
              <Icon name="alerts" />
            </span>
            <div>
              <h2>Alerts, Follow-Up &amp; Governed Exports</h2>
              <p>
                Database-backed alert lifecycle (<code>OPEN → ACKNOWLEDGED → RESOLVED</code>)
                scoped to your server-resolved role (<code>{actor.role}</code>).
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void loadWorkspace()}
              disabled={loading || busyAction !== null}
              data-testid="refresh-alerts-btn"
            >
              Refresh
            </button>
            <button
              type="button"
              className="primary-button"
              onClick={() => void handleExport("CSV")}
              disabled={!canExport || busyAction !== null}
              data-testid="export-alerts-csv-btn"
            >
              {busyAction === "export-CSV" ? "Exporting…" : "Export CSV"}
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void handleExport("PDF")}
              disabled={!canExport || busyAction !== null}
              data-testid="export-alerts-pdf-btn"
            >
              {busyAction === "export-PDF" ? "Exporting…" : "Export PDF"}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="error-banner" role="alert" data-testid="alerts-error-banner">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="ergonomics-notice" role="status" data-testid="alerts-status-banner">
            <Icon name="check" />
            <span>{statusMsg}</span>
          </div>
        )}

        {summary && (
          <div className="actor-detail-grid" data-testid="alert-summary-stats">
            <article className="detail-tile">
              <span className="detail-label">Total Scoped Alerts</span>
              <strong>{summary.total}</strong>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Open</span>
              <strong>{summary.open}</strong>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Acknowledged</span>
              <strong>{summary.acknowledged}</strong>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Resolved</span>
              <strong>{summary.resolved}</strong>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Escalated (L1+)</span>
              <strong>{summary.escalated}</strong>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Unread Notifications</span>
              <strong>{summary.unreadNotifications}</strong>
            </article>
          </div>
        )}

        {notifications.length > 0 && (
          <div className="scope-preview-row" data-testid="alert-notifications-strip">
            <div style={{ width: "100%" }}>
              <span className="detail-label">
                In-App Notifications ({notifications.filter((n) => !n.readAt).length} unread)
              </span>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginTop: "0.4rem" }}>
                {notifications.slice(0, 3).map((notif) => (
                  <div
                    key={notif.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.75rem",
                    }}
                  >
                    <span>
                      <strong>{notif.title}</strong> — {notif.bodySummary ?? notif.notificationType}{" "}
                      <small>({formatUtc(notif.createdAt)})</small>
                    </span>
                    {!notif.readAt && (
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => void handleMarkRead(notif.id)}
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {loading ? (
        <section className="surface">
          <p>Loading scoped alerts…</p>
        </section>
      ) : alerts.length === 0 ? (
        <section className="surface" data-testid="alerts-empty-state">
          <p>
            No alerts are currently in your authorized scope. Alerts are created automatically when a
            KPI evaluation records a <code>KPIBreach</code>.
          </p>
        </section>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(260px, 1fr) minmax(360px, 2fr)",
            gap: "1rem",
            alignItems: "start",
          }}
        >
          <section className="surface" aria-label="Alert inbox">
            <div className="surface-toolbar">
              <h3>Alert Inbox ({totalAlerts})</h3>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
              <select
                aria-label="Filter by state"
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value);
                  setPage(1);
                }}
                data-testid="filter-alert-state"
              >
                <option value="">All States</option>
                <option value="OPEN">OPEN</option>
                <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
                <option value="RESOLVED">RESOLVED</option>
              </select>
              <select
                aria-label="Filter by breach type"
                value={breachFilter}
                onChange={(e) => {
                  setBreachFilter(e.target.value);
                  setPage(1);
                }}
                data-testid="filter-alert-breach"
              >
                <option value="">All Severities</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="WARNING">WARNING</option>
              </select>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {alerts.map((item) => {
                const isSelected = selectedAlert?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    data-testid={`alert-row-${item.id}`}
                    className="module-directory-card"
                    style={{
                      textAlign: "left",
                      borderColor: isSelected ? "var(--accent, #2563eb)" : undefined,
                    }}
                  >
                    <div className="module-card-head">
                      <span className={`status-pill ${stateTone(item.lifecycleState)}`}>
                        {item.lifecycleState}
                      </span>
                      <small>L{item.escalationLevel}</small>
                    </div>
                    <strong>
                      {item.breach?.type ?? "BREACH"} · {item.assignment.targetType}
                    </strong>
                    <small>
                      Follow-up: {item.followUp?.status ?? "NOT_STARTED"} ·{" "}
                      {formatUtc(item.createdAt)}
                    </small>
                  </button>
                );
              })}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: "0.75rem",
              }}
              data-testid="alerts-pagination"
            >
              <button
                type="button"
                className="secondary-button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <small>
                Page {page} of {Math.max(1, Math.ceil(totalAlerts / pageSize))}
              </small>
              <button
                type="button"
                className="secondary-button"
                disabled={page * pageSize >= totalAlerts || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </section>

          {selectedAlert && (
            <section className="surface" data-testid="alert-detail-panel">
              <div className="surface-toolbar">
                <div>
                  <h3>Alert Detail</h3>
                  <small>
                    ID: <code>{selectedAlert.id}</code>
                  </small>
                </div>
                <span className={`status-pill ${stateTone(selectedAlert.lifecycleState)}`}>
                  {selectedAlert.lifecycleState}
                </span>
              </div>

              <div className="actor-detail-grid">
                <article className="detail-tile">
                  <span className="detail-label">Breach Detection</span>
                  <strong>{selectedAlert.breach?.type ?? "KPI_BREACH"}</strong>
                  <small>Detected: {formatUtc(selectedAlert.breach?.detectedAt)}</small>
                </article>
                <article className="detail-tile">
                  <span className="detail-label">Escalation Level</span>
                  <strong>Level {selectedAlert.escalationLevel}</strong>
                  <small>Created: {formatUtc(selectedAlert.createdAt)}</small>
                </article>
                <article className="detail-tile">
                  <span className="detail-label">Acknowledged</span>
                  <strong>{selectedAlert.acknowledgedAt ? "Yes" : "Pending"}</strong>
                  <small>{formatUtc(selectedAlert.acknowledgedAt)}</small>
                </article>
                <article className="detail-tile">
                  <span className="detail-label">Resolved</span>
                  <strong>{selectedAlert.resolvedAt ? "Yes" : "Pending"}</strong>
                  <small>{formatUtc(selectedAlert.resolvedAt)}</small>
                </article>
              </div>

              {selectedAlert.lifecycleState === "OPEN" && (
                <div style={{ marginTop: "1rem" }}>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => void handleAcknowledge()}
                    disabled={!canUpdate || busyAction !== null}
                    data-testid="acknowledge-alert-btn"
                  >
                    {busyAction === "acknowledge" ? "Acknowledging…" : "Acknowledge Alert"}
                  </button>
                </div>
              )}

              {selectedAlert.lifecycleState !== "RESOLVED" && (
                <>
                  <form
                    onSubmit={(e) => void handleSaveFollowUp(e)}
                    style={{ marginTop: "1.25rem", display: "grid", gap: "0.5rem" }}
                    data-testid="follow-up-form"
                  >
                    <h4>Mandatory Follow-Up</h4>
                    <label>
                      Status
                      <select
                        value={followUpStatus}
                        onChange={(e) => setFollowUpStatus(e.target.value as FollowUpStatus)}
                        disabled={!canUpdate || busyAction !== null}
                        data-testid="follow-up-status-select"
                      >
                        <option value="NOT_STARTED">NOT_STARTED</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="BLOCKED">BLOCKED</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                    </label>
                    <label>
                      Follow-up Summary
                      <input
                        type="text"
                        value={followUpSummary}
                        onChange={(e) => setFollowUpSummary(e.target.value)}
                        placeholder="Action taken to address the KPI breach"
                        disabled={!canUpdate || busyAction !== null}
                        data-testid="follow-up-summary-input"
                      />
                    </label>
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!canUpdate || busyAction !== null}
                      data-testid="save-follow-up-btn"
                    >
                      {busyAction === "followUp" ? "Saving…" : "Save Follow-Up"}
                    </button>
                  </form>

                  <form
                    onSubmit={(e) => void handleSaveRootCause(e)}
                    style={{ marginTop: "1.25rem", display: "grid", gap: "0.5rem" }}
                    data-testid="root-cause-form"
                  >
                    <h4>Root Cause</h4>
                    <label>
                      Category
                      <select
                        value={rootCauseCategory}
                        onChange={(e) => setRootCauseCategory(e.target.value)}
                        disabled={!canUpdate || busyAction !== null}
                        data-testid="root-cause-category-select"
                      >
                        {categories.map((cat) => (
                          <option key={cat.name} value={cat.name}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Root Cause Note
                      <input
                        type="text"
                        value={rootCauseNote}
                        onChange={(e) => setRootCauseNote(e.target.value)}
                        placeholder="Explain why the KPI breached target"
                        disabled={!canUpdate || busyAction !== null}
                        data-testid="root-cause-note-input"
                      />
                    </label>
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!canUpdate || busyAction !== null}
                      data-testid="save-root-cause-btn"
                    >
                      {busyAction === "rootCause" ? "Saving…" : "Save Root Cause"}
                    </button>
                  </form>

                  <form
                    onSubmit={(e) => void handleResolve(e)}
                    style={{ marginTop: "1.25rem", display: "grid", gap: "0.5rem" }}
                    data-testid="resolve-alert-form"
                  >
                    <h4>Resolve Alert</h4>
                    {!followUpCompleted && (
                      <small data-testid="follow-up-required-hint">
                        A <code>COMPLETED</code> follow-up record is required before resolution.
                      </small>
                    )}
                    <label>
                      Resolution Reason
                      <input
                        type="text"
                        value={resolutionReason}
                        onChange={(e) => setResolutionReason(e.target.value)}
                        placeholder="Document final resolution reason"
                        disabled={
                          !canResolve ||
                          selectedAlert.lifecycleState !== "ACKNOWLEDGED" ||
                          !followUpCompleted ||
                          busyAction !== null
                        }
                        data-testid="resolution-reason-input"
                      />
                    </label>
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={
                        !canResolve ||
                        selectedAlert.lifecycleState !== "ACKNOWLEDGED" ||
                        !followUpCompleted ||
                        busyAction !== null
                      }
                      data-testid="resolve-alert-btn"
                    >
                      {busyAction === "resolve" ? "Resolving…" : "Resolve Alert"}
                    </button>
                  </form>
                </>
              )}

              {selectedAlert.lifecycleState === "RESOLVED" && (
                <div className="ergonomics-notice" style={{ marginTop: "1rem" }}>
                  <Icon name="check" />
                  <span>
                    Resolved: <strong>{selectedAlert.resolutionReason}</strong>
                  </span>
                </div>
              )}

              <div style={{ marginTop: "1.5rem" }} data-testid="alert-escalations-section">
                <h4>Escalation Timeline ({selectedAlert.escalations?.length ?? 0})</h4>
                {!selectedAlert.escalations || selectedAlert.escalations.length === 0 ? (
                  <small>No escalation records yet.</small>
                ) : (
                  <ul style={{ paddingLeft: "1.1rem", marginTop: "0.5rem" }}>
                    {selectedAlert.escalations.map((esc) => (
                      <li key={esc.id} style={{ marginBottom: "0.3rem" }}>
                        <strong>Level {esc.escalationLevel}</strong> ·{" "}
                        {esc.reason ?? "Escalated"} · <small>{formatUtc(esc.escalatedAt)}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div style={{ marginTop: "1.5rem" }} data-testid="alert-comments-section">
                <h4>Comments &amp; Context ({selectedAlert.comments?.length ?? 0})</h4>
                {selectedAlert.comments && selectedAlert.comments.length > 0 ? (
                  <ul style={{ paddingLeft: "1.1rem", marginTop: "0.5rem" }}>
                    {selectedAlert.comments.map((c) => (
                      <li key={c.id} style={{ marginBottom: "0.35rem" }}>
                        <code>{c.commentType}</code> ·{" "}
                        <strong>{c.authorName ?? c.authorUserId.slice(0, 8)}</strong>: {c.body}{" "}
                        <small>({formatUtc(c.createdAt)})</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <small>No comments recorded yet.</small>
                )}
                <form
                  onSubmit={(e) => void handleAddComment(e)}
                  style={{ marginTop: "0.6rem", display: "flex", gap: "0.5rem" }}
                  data-testid="add-comment-form"
                >
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Add workflow comment or context"
                    disabled={!canUpdate || busyAction !== null}
                    data-testid="comment-body-input"
                  />
                  <button
                    type="submit"
                    className="secondary-button"
                    disabled={!canUpdate || busyAction !== null}
                    data-testid="add-comment-btn"
                  >
                    {busyAction === "comment" ? "Posting…" : "Add Comment"}
                  </button>
                </form>
              </div>

              <div style={{ marginTop: "1.5rem" }} data-testid="alert-evidence-section">
                <h4>Evidence Attachments ({selectedAlert.evidence?.length ?? 0})</h4>
                {selectedAlert.evidence && selectedAlert.evidence.length > 0 ? (
                  <ul style={{ paddingLeft: "1.1rem", marginTop: "0.5rem" }}>
                    {selectedAlert.evidence.map((ev) => (
                      <li key={ev.id} style={{ marginBottom: "0.35rem" }}>
                        <strong>{ev.fileName ?? ev.id}</strong> ({ev.mediaType}) · Scan:{" "}
                        <code>{ev.scanStatus}</code> ·{" "}
                        <small>{formatUtc(ev.createdAt)}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <small>No evidence attached yet.</small>
                )}
                <form
                  onSubmit={(e) => void handleAddEvidence(e)}
                  style={{ marginTop: "0.6rem", display: "grid", gap: "0.4rem" }}
                  data-testid="add-evidence-form"
                >
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <input
                      type="text"
                      value={evidenceFileName}
                      onChange={(e) => setEvidenceFileName(e.target.value)}
                      placeholder="Evidence file name (e.g. stock-count.pdf)"
                      disabled={!canUpdate || busyAction !== null}
                      data-testid="evidence-filename-input"
                    />
                    <select
                      value={evidenceMediaType}
                      onChange={(e) => setEvidenceMediaType(e.target.value)}
                      disabled={!canUpdate || busyAction !== null}
                      data-testid="evidence-mediatype-select"
                    >
                      <option value="application/pdf">application/pdf</option>
                      <option value="text/csv">text/csv</option>
                      <option value="text/plain">text/plain</option>
                      <option value="image/png">image/png</option>
                      <option value="image/jpeg">image/jpeg</option>
                    </select>
                    <button
                      type="submit"
                      className="secondary-button"
                      disabled={!canUpdate || busyAction !== null}
                      data-testid="add-evidence-btn"
                    >
                      {busyAction === "evidence" ? "Attaching…" : "Attach Evidence"}
                    </button>
                  </div>
                </form>
              </div>

              <div style={{ marginTop: "1.5rem" }} data-testid="alert-audit-trail">
                <h4>Append-Only Audit Trail ({auditEvents.length})</h4>
                {auditEvents.length === 0 ? (
                  <small>No audit events recorded for this alert yet.</small>
                ) : (
                  <ul style={{ paddingLeft: "1.1rem", marginTop: "0.5rem" }}>
                    {auditEvents.map((ev) => (
                      <li key={ev.id} style={{ marginBottom: "0.35rem" }}>
                        <code>{ev.action}</code> ({ev.outcome}) · {ev.actorDomain} ·{" "}
                        <small>{formatUtc(ev.occurredAt)}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {canExport && (
        <section className="surface" data-testid="export-jobs-panel">
          <div className="surface-toolbar">
            <div>
              <h3>Export Jobs &amp; Governed Downloads</h3>
              <p>
                Sync (<code>&lt;= 10,000</code> rows) and Async (<code>&gt; 10,000</code> rows)
                exports with 15-minute link expiry enforcement.
              </p>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                void fetchCustomerExportJobs()
                  .then((rows) => setExportJobs(rows))
                  .catch(() => undefined)
              }
              data-testid="refresh-export-jobs-btn"
            >
              Poll Status
            </button>
          </div>
          {exportJobs.length === 0 ? (
            <small>No export jobs requested yet.</small>
          ) : (
            <div style={{ display: "grid", gap: "0.5rem" }}>
              {exportJobs.map((job) => (
                <div
                  key={job.jobId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                    padding: "0.5rem 0",
                    borderBottom: "1px solid var(--border, #e5e7eb)",
                  }}
                  data-testid={`export-job-row-${job.jobId}`}
                >
                  <div>
                    <strong>
                      {job.format} · {job.jobId.slice(0, 8)}
                    </strong>{" "}
                    <span className="status-pill tone-neutral">{job.status}</span>
                    <div>
                      <small>
                        Rows: {job.rowCount} · Expires:{" "}
                        {job.expiresAt ? formatUtc(job.expiresAt) : "—"}
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void handleDownloadExportJob(job.jobId)}
                    disabled={busyAction !== null}
                    data-testid={`download-export-job-${job.jobId}`}
                  >
                    {busyAction === `download-${job.jobId}` ? "Downloading…" : "Download"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="surface" data-testid="customer-audit-explorer">
        <div className="surface-toolbar">
          <div>
            <h3>Scoped Audit Explorer</h3>
            <p>
              Append-only <code>GET /api/v1/customer/audit-events</code> scoped to your
              server-resolved role with sensitive metadata masked.
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void loadAuditExplorer()}
            disabled={auditExplorerLoading}
            data-testid="refresh-audit-explorer-btn"
          >
            {auditExplorerLoading ? "Loading…" : "Refresh Audit"}
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
          <select
            aria-label="Filter audit outcome"
            value={auditOutcomeFilter}
            onChange={(e) => {
              setAuditOutcomeFilter(e.target.value);
              setAuditExplorerPage(1);
            }}
            data-testid="audit-filter-outcome"
          >
            <option value="">All Outcomes</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="DENIED">DENIED</option>
            <option value="FAILED">FAILED</option>
          </select>
          <select
            aria-label="Filter audit resource type"
            value={auditResourceFilter}
            onChange={(e) => {
              setAuditResourceFilter(e.target.value);
              setAuditExplorerPage(1);
            }}
            data-testid="audit-filter-resource"
          >
            <option value="">All Resources</option>
            <option value="Alert">Alert</option>
            <option value="ExportJob">ExportJob</option>
            <option value="KPIBreach">KPIBreach</option>
          </select>
          <input
            type="text"
            value={auditActionFilter}
            onChange={(e) => {
              setAuditActionFilter(e.target.value);
              setAuditExplorerPage(1);
            }}
            placeholder="Filter by action (e.g. ALERT_EXPORT_GENERATED)"
            data-testid="audit-filter-action"
          />
        </div>

        {auditExplorerError && (
          <div className="error-banner" role="alert" data-testid="audit-explorer-error">
            {auditExplorerError}
          </div>
        )}
        {!auditExplorerLoading && !auditExplorerError && auditExplorerItems.length === 0 ? (
          <div className="empty-state" data-testid="audit-explorer-empty">
            No scoped audit events match your current filters.
          </div>
        ) : (
          <>
            <ul style={{ paddingLeft: "1.1rem" }} data-testid="audit-explorer-list">
              {auditExplorerItems.map((ev) => (
                <li key={ev.id} style={{ marginBottom: "0.45rem" }}>
                  <code>{ev.action}</code> ({ev.outcome}) · {ev.resourceType} ·{" "}
                  <small>{ev.actorDomain}</small> · <small>{formatUtc(ev.occurredAt)}</small>
                  {ev.metadata && (
                    <div>
                      <small>
                        <code>{JSON.stringify(ev.metadata)}</code>
                      </small>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.75rem" }}>
              <small>
                Page {auditExplorerPage} · {auditExplorerTotal} total
              </small>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={auditExplorerPage <= 1 || auditExplorerLoading}
                  onClick={() => setAuditExplorerPage((p) => Math.max(1, p - 1))}
                  data-testid="audit-prev-page"
                >
                  Prev
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={auditExplorerPage * 10 >= auditExplorerTotal || auditExplorerLoading}
                  onClick={() => setAuditExplorerPage((p) => p + 1)}
                  data-testid="audit-next-page"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
