import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { JSX } from "react";
import {
  canTransitionOperationalIncident,
  isPlatformIncidentMutationAllowed,
  OPERATIONAL_INCIDENT_ACTIONS,
  OPERATIONAL_INCIDENT_SERVICES,
  OPERATIONAL_INCIDENT_SEVERITIES,
  type OperationalIncidentAction,
  type OperationalIncidentAdvisoryResponseDto,
  type OperationalIncidentService,
  type OperationalIncidentSeverity,
  type OperationalIncidentViewDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  createPlatformIncident,
  executeOperationalIncidentAction,
  fetchPlatformIncidents,
  generateOperationalIncidentAdvisory,
  isSessionInvalidationErrorCode,
  type ParsedApiError,
  type PlatformActorView,
} from "../api";
import { Icon } from "./Icons";

const INCIDENT_ACTION_LABELS: Readonly<
  Record<OperationalIncidentAction, string>
> = {
  ACKNOWLEDGE: "Acknowledge",
  ADD_NOTE: "Add Update",
  RESOLVE: "Resolve",
};

function severityTone(severity: OperationalIncidentSeverity): string {
  switch (severity) {
    case "CRITICAL":
    case "HIGH":
      return "tone-unavailable";
    case "MEDIUM":
      return "tone-degraded";
    default:
      return "tone-ready";
  }
}

function statusTone(status: OperationalIncidentViewDto["status"]): string {
  switch (status) {
    case "OPEN":
      return "tone-unavailable";
    case "ACKNOWLEDGED":
      return "tone-degraded";
    case "RESOLVED":
      return "tone-ready";
    default:
      return "tone-pending";
  }
}

export function PlatformIncidentsPanel({
  actor,
  onSessionInvalidated,
}: {
  readonly actor: PlatformActorView | null;
  readonly onSessionInvalidated: (error: ParsedApiError) => void;
}): JSX.Element {
  const [incidents, setIncidents] = useState<
    readonly OperationalIncidentViewDto[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<ParsedApiError | null>(null);

  const [serviceName, setServiceName] =
    useState<OperationalIncidentService>("scheduler");
  const [severity, setSeverity] =
    useState<OperationalIncidentSeverity>("MEDIUM");
  const [title, setTitle] = useState("");
  const [initialNote, setInitialNote] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<ParsedApiError | null>(null);

  const [actionNotes, setActionNotes] = useState<Readonly<Record<string, string>>>({});
  const [activeMutationId, setActiveMutationId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<ParsedApiError | null>(null);

  const [advisories, setAdvisories] = useState<
    Readonly<Record<string, OperationalIncidentAdvisoryResponseDto>>
  >({});
  const [advisoryLoadingId, setAdvisoryLoadingId] = useState<string | null>(null);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string): ParsedApiError | null => {
      if (err instanceof ApiRequestError) {
        const parsed: ParsedApiError = {
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        };
        if (isSessionInvalidationErrorCode(err.code)) {
          onSessionInvalidated(parsed);
          return null;
        }
        return parsed;
      }
      return {
        status: 0,
        code: "UNEXPECTED_ERROR",
        message: fallbackMessage,
      };
    },
    [onSessionInvalidated],
  );

  const loadIncidents = useCallback(async (): Promise<void> => {
    if (!actor) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await fetchPlatformIncidents();
      setIncidents(response.items);
    } catch (err: unknown) {
      const parsed = handleApiError(
        err,
        "Unable to load operational incidents.",
      );
      if (parsed) setLoadError(parsed);
    } finally {
      setIsLoading(false);
    }
  }, [actor, handleApiError]);

  useEffect(() => {
    if (actor) {
      void loadIncidents();
    } else {
      setIncidents([]);
      setLoadError(null);
    }
  }, [actor, loadIncidents]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setCreateError(null);
    setIsCreating(true);
    try {
      const created = await createPlatformIncident({
        serviceName,
        severity,
        title,
        note: initialNote,
      });
      setIncidents((prev) => [created, ...prev]);
      setTitle("");
      setInitialNote("");
    } catch (err: unknown) {
      const parsed = handleApiError(err, "Unable to open operational incident.");
      if (parsed) setCreateError(parsed);
    } finally {
      setIsCreating(false);
    }
  }

  async function handleIncidentAction(
    incidentId: string,
    action: OperationalIncidentAction,
  ): Promise<void> {
    setMutationError(null);
    setActiveMutationId(incidentId);
    const note = (actionNotes[incidentId] ?? "").trim();
    try {
      const updated = await executeOperationalIncidentAction(incidentId, {
        action,
        note,
      });
      setIncidents((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setActionNotes((prev) => ({ ...prev, [incidentId]: "" }));
    } catch (err: unknown) {
      const parsed = handleApiError(err, "Unable to update incident.");
      if (parsed) setMutationError(parsed);
    } finally {
      setActiveMutationId(null);
    }
  }

  async function handleRequestAdvisory(incidentId: string): Promise<void> {
    setMutationError(null);
    setAdvisoryLoadingId(incidentId);
    try {
      const advisory = await generateOperationalIncidentAdvisory(incidentId);
      setAdvisories((prev) => ({ ...prev, [incidentId]: advisory }));
    } catch (err: unknown) {
      const parsed = handleApiError(
        err,
        "Unable to generate advisory AI triage.",
      );
      if (parsed) setMutationError(parsed);
    } finally {
      setAdvisoryLoadingId(null);
    }
  }

  if (!actor) {
    return (
      <section
        className="surface incident-queue-surface"
        data-testid="incidents-auth-required"
      >
        <div className="surface-toolbar">
          <div>
            <h2>Operational incident queue</h2>
            <p>
              Sign in as a verified PlatformOperator to inspect or manage
              persisted operational incidents.
            </p>
          </div>
          <span className="count-label">AUTH REQUIRED</span>
        </div>
        <div className="empty-state compact-empty">
          <div className="empty-icon">
            <Icon name="lock" />
          </div>
          <h3>Platform operator session required</h3>
          <p>
            Protected operational incident endpoints enforce default-deny
            PlatformOperator authentication and Role + Scope + Permission
            checks (`DEMO_14`).
          </p>
        </div>
      </section>
    );
  }

  const canMutate = isPlatformIncidentMutationAllowed(actor.role);

  return (
    <section
      className="surface incident-queue-surface"
      data-testid="platform-incidents-surface"
    >
      <div className="surface-toolbar">
        <div>
          <h2>Operational incident queue</h2>
          <p>
            Persisted PostgreSQL incident lifecycle (
            <code>OPEN → ACKNOWLEDGED → RESOLVED</code>) with append-only{" "}
            <code>AuditEvent</code> logging and advisory D-049 triage.
          </p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => void loadIncidents()}
          disabled={isLoading}
          data-testid="refresh-incidents-button"
        >
          <Icon name="refresh" className={isLoading ? "spin-icon" : undefined} />
          <span>{isLoading ? "Refreshing…" : "Refresh incidents"}</span>
        </button>
      </div>

      <div className="platform-auth-body">
        {!canMutate && (
          <div
            className="session-expired-banner"
            role="status"
            data-testid="incidents-readonly-notice"
          >
            <Icon name="lock" />
            <div>
              <strong>Read-only incident queue for Support Agent</strong>
              <p>
                Your role (<code>{actor.role}</code>) can inspect persisted
                incidents and request D-049 advisory triage, while creating or
                transitioning incidents requires Platform Super Admin or
                Operations Agent.
              </p>
            </div>
          </div>
        )}

        {loadError && (
          <div className="api-error-banner" role="alert">
            <div className="api-error-header">
              <Icon name="error" />
              <strong>{loadError.code}</strong>
            </div>
            <p>{loadError.message}</p>
          </div>
        )}

        {mutationError && (
          <div className="api-error-banner" role="alert">
            <div className="api-error-header">
              <Icon name="error" />
              <strong>{mutationError.code}</strong>
            </div>
            <p>{mutationError.message}</p>
          </div>
        )}

        {canMutate && (
          <form
            className="incident-create-form"
            onSubmit={(e) => void handleCreate(e)}
            data-testid="incident-create-form"
          >
            <div className="incident-create-header">
              <h3>Open Operational Incident</h3>
              <span className="count-label">{actor.role}</span>
            </div>

            {createError && (
              <div className="api-error-banner" role="alert">
                <div className="api-error-header">
                  <Icon name="error" />
                  <strong>{createError.code}</strong>
                </div>
                <p>{createError.message}</p>
              </div>
            )}

            <div className="incident-create-grid">
              <label className="form-field">
                Service
                <select
                  name="serviceName"
                  value={serviceName}
                  onChange={(e) =>
                    setServiceName(e.target.value as OperationalIncidentService)
                  }
                  disabled={isCreating}
                >
                  {OPERATIONAL_INCIDENT_SERVICES.map((svc) => (
                    <option key={svc} value={svc}>
                      {svc}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                Severity
                <select
                  name="severity"
                  value={severity}
                  onChange={(e) =>
                    setSeverity(e.target.value as OperationalIncidentSeverity)
                  }
                  disabled={isCreating}
                >
                  {OPERATIONAL_INCIDENT_SEVERITIES.map((sev) => (
                    <option key={sev} value={sev}>
                      {sev}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                Incident title
                <input
                  type="text"
                  name="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short operational summary (min 3 chars)"
                  disabled={isCreating}
                  required
                />
              </label>
            </div>

            <label className="form-field">
              Initial diagnostic note (required for audit trail)
              <input
                type="text"
                name="note"
                value={initialNote}
                onChange={(e) => setInitialNote(e.target.value)}
                placeholder="Observed failure signal or dependency symptom"
                disabled={isCreating}
                required
              />
            </label>

            <div className="panel-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={
                  isCreating ||
                  title.trim().length < 3 ||
                  initialNote.trim().length < 3
                }
                data-testid="incident-create-submit"
              >
                {isCreating ? "Opening…" : "Open incident"}
              </button>
            </div>
          </form>
        )}

        {incidents.length === 0 && !isLoading ? (
          <div className="empty-state compact-empty" data-testid="incidents-empty-state">
            <div className="empty-icon">
              <Icon name="shield" />
            </div>
            <h3>No operational incidents recorded</h3>
            <p>
              Persisted platform incidents created by Operations Agent or
              Platform Super Admin will appear here with their full audit timeline.
            </p>
          </div>
        ) : (
          <div className="incident-card-list" data-testid="incident-card-list">
            {incidents.map((incident) => {
              const noteValue = actionNotes[incident.id] ?? "";
              const advisory = advisories[incident.id];
              const isBusy = activeMutationId === incident.id;
              const isAdvisoryLoading = advisoryLoadingId === incident.id;

              return (
                <article
                  className="incident-card"
                  key={incident.id}
                  data-testid={`incident-card-${incident.id}`}
                >
                  <div className="incident-card-top">
                    <div>
                      <strong>{incident.title}</strong>
                      <small>
                        Service: <code>{incident.serviceName}</code> · Opened:{" "}
                        {new Date(incident.openedAt).toLocaleString()}
                      </small>
                    </div>
                    <div className="incident-badges">
                      <span className={`dep-pill ${severityTone(incident.severity)}`}>
                        {incident.severity}
                      </span>
                      <span
                        className={`dep-pill ${statusTone(incident.status)}`}
                        data-testid={`incident-status-${incident.id}`}
                      >
                        {incident.status}
                      </span>
                    </div>
                  </div>

                  <div className="incident-timeline">
                    {incident.updates.map((upd) => (
                      <div className="incident-timeline-row" key={upd.id}>
                        <span className="count-label">{upd.updateType}</span>
                        <span>
                          <strong>{upd.authorLabel}:</strong> {upd.note}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="incident-advisory-row">
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={isAdvisoryLoading}
                      onClick={() => void handleRequestAdvisory(incident.id)}
                      data-testid={`incident-advisory-btn-${incident.id}`}
                    >
                      {isAdvisoryLoading
                        ? "Analyzing…"
                        : "Generate AI Advisory Triage (D-049)"}
                    </button>
                  </div>

                  {advisory && (
                    <div
                      className="advisory-triage-box"
                      data-testid={`incident-advisory-box-${incident.id}`}
                    >
                      <div className="advisory-triage-header">
                        <strong>
                          Advisory Triage ({advisory.providerModel})
                        </strong>
                        <span className="count-label">ADVISORY ONLY · D-049</span>
                      </div>
                      <p>{advisory.summary}</p>
                      <ul>
                        {advisory.recommendedNextChecks.map((check) => (
                          <li key={check}>{check}</li>
                        ))}
                      </ul>
                      <small>{advisory.limitations.join(" ")}</small>
                    </div>
                  )}

                  {canMutate && (
                    <div className="incident-actions-bar">
                      <input
                        type="text"
                        value={noteValue}
                        onChange={(e) =>
                          setActionNotes((prev) => ({
                            ...prev,
                            [incident.id]: e.target.value,
                          }))
                        }
                        placeholder="Mandatory operator update/confirmation note (min 3 chars)"
                        disabled={isBusy}
                        data-testid={`incident-action-note-${incident.id}`}
                      />
                      <div className="allowlisted-actions-row">
                        {OPERATIONAL_INCIDENT_ACTIONS.map((action) => {
                          const allowedNow = canTransitionOperationalIncident(
                            incident.status,
                            action,
                          );
                          return (
                            <button
                              key={action}
                              type="button"
                              className="secondary-button"
                              disabled={
                                isBusy || !allowedNow || noteValue.trim().length < 3
                              }
                              onClick={() =>
                                void handleIncidentAction(incident.id, action)
                              }
                              data-testid={`incident-action-${action}-${incident.id}`}
                            >
                              {INCIDENT_ACTION_LABELS[action]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
