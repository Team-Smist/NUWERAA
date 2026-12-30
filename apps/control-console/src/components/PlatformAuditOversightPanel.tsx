import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type JSX,
} from "react";
import type {
  ActorDomain,
  AuditOutcome,
  TenantSummaryDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  fetchPlatformAuditEvents,
  isSessionInvalidationErrorCode,
  listPlatformTenants,
  PLATFORM_AUDIT_ACTOR_DOMAINS,
  PLATFORM_AUDIT_OUTCOMES,
  type ParsedApiError,
  type PlatformActorView,
  type PlatformAuditEventItemDto,
  type PlatformAuditEventListResponseDto,
  type PlatformAuditEventQuery,
} from "../api";
import { formatPlatformRoleLabel } from "../navigation";
import { Icon } from "./Icons";

const CUSTOM_TENANT_OPTION = "__CUSTOM_TENANT_UUID__";
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export function isPlatformAuditOversightAllowed(
  actor: PlatformActorView | null,
): boolean {
  if (!actor || actor.domain !== "PLATFORM") return false;
  const roleAllowed =
    actor.role === "PLATFORM_SUPER_ADMIN" || actor.role === "OPERATIONS_AGENT";
  return roleAllowed && actor.permissionCodes.includes("VIEW");
}

function outcomePillTone(outcome: AuditOutcome): string {
  switch (outcome) {
    case "SUCCESS":
      return "tone-ready";
    case "DENIED":
      return "tone-unavailable";
    case "FAILED":
      return "tone-degraded";
    default:
      return "tone-neutral";
  }
}

function domainPillTone(domain: ActorDomain): string {
  switch (domain) {
    case "PLATFORM":
      return "tone-ready";
    case "CUSTOMER":
      return "tone-neutral";
    case "SYSTEM":
      return "tone-degraded";
    default:
      return "tone-neutral";
  }
}

function formatUtcTimestamp(iso: string): {
  readonly primary: string;
  readonly utcIso: string;
} {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { primary: iso, utcIso: iso };
  }
  const utcIso = parsed.toISOString();
  const primary = utcIso.replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
  return { primary, utcIso };
}

function describeEventActor(event: PlatformAuditEventItemDto): {
  readonly identifier: string;
  readonly secondary: string | null;
} {
  if (event.actorDomain === "PLATFORM") {
    return {
      identifier: event.actorPlatformOperatorId ?? "Unknown operator",
      secondary: "PlatformOperator ID",
    };
  }
  if (event.actorDomain === "CUSTOMER") {
    return {
      identifier: event.actorUserId ?? "Redacted user",
      secondary: "Customer User ID",
    };
  }
  return {
    identifier: event.systemActorKey ?? "system",
    secondary: event.actorUserId
      ? `Initiating User: ${event.actorUserId}`
      : "System actor key",
  };
}

function containsMaskedValue(value: unknown): boolean {
  if (value === "[MASKED]") return true;
  if (Array.isArray(value)) {
    return value.some((entry) => containsMaskedValue(entry));
  }
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((entry) =>
      containsMaskedValue(entry),
    );
  }
  return false;
}

function toIsoBoundaryOrRaw(localDateTimeValue: string): string | undefined {
  const trimmed = localDateTimeValue.trim();
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  return parsed.toISOString();
}

function toParsedError(err: unknown, fallbackMessage: string): ParsedApiError {
  if (err instanceof ApiRequestError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      ...(err.traceId ? { traceId: err.traceId } : {}),
    };
  }
  return {
    status: 0,
    code: "API_UNREACHABLE",
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

function isForbiddenAuditError(error: ParsedApiError | null): boolean {
  if (!error) return false;
  return (
    error.status === 403 ||
    error.code === "SCOPE_DENIED" ||
    error.code === "FORBIDDEN_ROLE" ||
    error.code === "PERMISSION_DENIED" ||
    error.code === "IDENTITY_DOMAIN_MISMATCH"
  );
}

export interface PlatformAuditOversightPanelProps {
  readonly actor: PlatformActorView | null;
  readonly onSessionInvalidated: (error: ParsedApiError) => void;
  readonly initialResponse?: PlatformAuditEventListResponseDto | null;
  readonly initialError?: ParsedApiError | null;
  readonly initialLoading?: boolean;
  readonly initialTenants?: readonly TenantSummaryDto[];
}

export function PlatformAuditOversightPanel({
  actor,
  onSessionInvalidated,
  initialResponse,
  initialError,
  initialLoading,
  initialTenants,
}: PlatformAuditOversightPanelProps): JSX.Element {
  const isAllowed = isPlatformAuditOversightAllowed(actor);
  const hasSeededState =
    initialResponse !== undefined ||
    initialError !== undefined ||
    initialLoading !== undefined;

  const [tenants, setTenants] = useState<readonly TenantSummaryDto[]>(
    initialTenants ?? [],
  );
  const [auditResponse, setAuditResponse] =
    useState<PlatformAuditEventListResponseDto | null>(initialResponse ?? null);
  const [isLoading, setIsLoading] = useState<boolean>(
    initialLoading ?? (isAllowed && !hasSeededState),
  );
  const [loadError, setLoadError] = useState<ParsedApiError | null>(
    initialError ?? null,
  );

  // Draft form filter inputs
  const [tenantSelect, setTenantSelect] = useState<string>("");
  const [customTenantId, setCustomTenantId] = useState<string>("");
  const [actorDomainInput, setActorDomainInput] = useState<"" | ActorDomain>("");
  const [outcomeInput, setOutcomeInput] = useState<"" | AuditOutcome>("");
  const [actionInput, setActionInput] = useState<string>("");
  const [resourceTypeInput, setResourceTypeInput] = useState<string>("");
  const [fromInput, setFromInput] = useState<string>("");
  const [toInput, setToInput] = useState<string>("");
  const [pageSizeInput, setPageSizeInput] = useState<number>(
    initialResponse?.pageSize ?? 20,
  );

  // Applied server query (drives real GET /api/v1/platform/audit-events calls)
  const [appliedQuery, setAppliedQuery] = useState<PlatformAuditEventQuery>({
    page: initialResponse?.page ?? 1,
    pageSize: initialResponse?.pageSize ?? 20,
  });

  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    initialResponse?.items[0]?.id ?? null,
  );

  const requestSeqRef = useRef<number>(0);

  const tenantMap = useMemo(() => {
    const map = new Map<string, TenantSummaryDto>();
    for (const tenant of tenants) {
      map.set(tenant.id, tenant);
    }
    return map;
  }, [tenants]);

  const tenantOptions = useMemo(() => {
    if (!actor) return [];
    if (actor.scopeType === "TENANT") {
      return actor.tenantScopeIds.map((tenantId) => {
        const summary = tenantMap.get(tenantId);
        return {
          id: tenantId,
          label: summary
            ? `${summary.code} — ${summary.displayName}`
            : tenantId,
        };
      });
    }
    return tenants.map((summary) => ({
      id: summary.id,
      label: `${summary.code} — ${summary.displayName}`,
    }));
  }, [actor, tenantMap, tenants]);

  const loadAuthorizedTenants = useCallback(async (): Promise<void> => {
    if (!isAllowed) return;
    try {
      const rows = await listPlatformTenants();
      setTenants(rows);
    } catch (err: unknown) {
      const parsed = toParsedError(err, "Unable to load authorized tenants.");
      if (parsed.status === 401 || isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
      }
    }
  }, [isAllowed, onSessionInvalidated]);

  const loadAuditEvents = useCallback(
    async (queryToRun: PlatformAuditEventQuery): Promise<void> => {
      if (!isAllowed) return;
      const seq = ++requestSeqRef.current;
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = await fetchPlatformAuditEvents(queryToRun);
        if (seq !== requestSeqRef.current) return;
        setAuditResponse(response);
        setSelectedEventId((prev) => {
          if (prev && response.items.some((item) => item.id === prev)) {
            return prev;
          }
          return response.items[0]?.id ?? null;
        });
      } catch (err: unknown) {
        if (seq !== requestSeqRef.current) return;
        const parsed = toParsedError(
          err,
          "Unable to load platform audit events.",
        );
        if (
          parsed.status === 401 ||
          isSessionInvalidationErrorCode(parsed.code)
        ) {
          onSessionInvalidated(parsed);
          return;
        }
        setLoadError(parsed);
      } finally {
        if (seq === requestSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [isAllowed, onSessionInvalidated],
  );

  useEffect(() => {
    if (!isAllowed) {
      setAuditResponse(null);
      setIsLoading(false);
      return;
    }
    void loadAuthorizedTenants();
  }, [isAllowed, loadAuthorizedTenants]);

  useEffect(() => {
    if (!isAllowed) return;
    void loadAuditEvents(appliedQuery);
  }, [appliedQuery, isAllowed, loadAuditEvents]);

  function resolveEffectiveTenantFilter(): string | undefined {
    if (tenantSelect === CUSTOM_TENANT_OPTION) {
      const trimmed = customTenantId.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    }
    const trimmed = tenantSelect.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  function handleApplyFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const nextQuery: PlatformAuditEventQuery = {
      tenantId: resolveEffectiveTenantFilter(),
      ...(actorDomainInput ? { actorDomain: actorDomainInput } : {}),
      ...(outcomeInput ? { outcome: outcomeInput } : {}),
      ...(actionInput.trim() ? { action: actionInput.trim().slice(0, 120) } : {}),
      ...(resourceTypeInput.trim()
        ? { resourceType: resourceTypeInput.trim().slice(0, 80) }
        : {}),
      ...(toIsoBoundaryOrRaw(fromInput)
        ? { from: toIsoBoundaryOrRaw(fromInput) }
        : {}),
      ...(toIsoBoundaryOrRaw(toInput)
        ? { to: toIsoBoundaryOrRaw(toInput) }
        : {}),
      page: 1,
      pageSize: pageSizeInput,
    };
    setAppliedQuery(nextQuery);
  }

  function handleResetFilters(): void {
    setTenantSelect("");
    setCustomTenantId("");
    setActorDomainInput("");
    setOutcomeInput("");
    setActionInput("");
    setResourceTypeInput("");
    setFromInput("");
    setToInput("");
    setPageSizeInput(20);
    setLoadError(null);
    setAppliedQuery({
      page: 1,
      pageSize: 20,
    });
  }

  function handlePageChange(targetPage: number): void {
    const safePage = Math.max(1, Math.floor(targetPage));
    setAppliedQuery((prev) => ({
      ...prev,
      page: safePage,
    }));
  }

  if (!actor) {
    return (
      <section
        className="surface audit-oversight-surface"
        data-testid="platform-audit-auth-required"
      >
        <div className="surface-toolbar">
          <div>
            <h2>Platform audit oversight</h2>
            <p>
              Sign in with a verified PlatformOperator MFA session to query{" "}
              <code>GET /api/v1/platform/audit-events</code>.
            </p>
          </div>
          <span className="count-label">AUTH REQUIRED</span>
        </div>
        <div className="empty-state compact-empty">
          <div className="empty-icon">
            <Icon name="lock" />
          </div>
          <h3>Platform operator authentication required</h3>
          <p>
            Platform audit oversight is isolated from customer user accounts and
            enforced server-side via Member 02 Role + Scope + Permission guards.
          </p>
        </div>
      </section>
    );
  }

  if (!isAllowed) {
    return (
      <section
        className="surface audit-oversight-surface"
        role="alert"
        data-testid="platform-audit-forbidden"
      >
        <div className="surface-toolbar">
          <div>
            <h2>Platform audit access denied</h2>
            <p>
              Server-side Role + Scope + Permission boundary for{" "}
              <code>GET /api/v1/platform/audit-events</code>
            </p>
          </div>
          <span className="status-pill tone-unavailable">HTTP 403 · SCOPE_DENIED</span>
        </div>
        <div className="empty-state compact-empty">
          <div className="empty-icon">
            <Icon name="lock" />
          </div>
          <h3>Insufficient platform role or permission</h3>
          <p>
            Your active operator context (
            <code>{formatPlatformRoleLabel(actor.role)}</code> · permissions:{" "}
            <code>{actor.permissionCodes.join(", ") || "none"}</code>) does not
            hold <code>PLATFORM_SUPER_ADMIN</code> or{" "}
            <code>OPERATIONS_AGENT</code> with <code>VIEW</code> permission.
          </p>
          <span>DEFAULT DENY · SERVER AUTHORIZATION ENFORCED</span>
        </div>
      </section>
    );
  }

  const items = auditResponse?.items ?? [];
  const total = auditResponse?.total ?? 0;
  const currentPage = auditResponse?.page ?? appliedQuery.page ?? 1;
  const currentPageSize = auditResponse?.pageSize ?? appliedQuery.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, currentPageSize)));
  const rangeStart = total === 0 ? 0 : (currentPage - 1) * currentPageSize + 1;
  const rangeEnd =
    total === 0 ? 0 : Math.min(total, rangeStart + Math.max(0, items.length - 1));

  const selectedEvent =
    items.find((item) => item.id === selectedEventId) ?? items[0] ?? null;

  const activeFilterCount = [
    appliedQuery.tenantId,
    appliedQuery.actorDomain,
    appliedQuery.outcome,
    appliedQuery.action,
    appliedQuery.resourceType,
    appliedQuery.from,
    appliedQuery.to,
  ].filter((value) => typeof value === "string" && value.length > 0).length;

  const forbiddenResponseError = isForbiddenAuditError(loadError)
    ? loadError
    : null;

  function renderTenantScopeCell(event: PlatformAuditEventItemDto): JSX.Element {
    if (!event.tenantId) {
      return (
        <div>
          <span className="status-pill tone-neutral">Global / Platform</span>
        </div>
      );
    }
    const knownTenant = tenantMap.get(event.tenantId);
    return (
      <div className="audit-cell-stack">
        <strong>
          {knownTenant
            ? `${knownTenant.code} · ${knownTenant.displayName}`
            : "Tenant-scoped"}
        </strong>
        <small>
          <code>{event.tenantId}</code>
        </small>
      </div>
    );
  }

  return (
    <div className="audit-oversight-stack" data-testid="platform-audit-oversight">
      <div className="overview-grid audit-summary-grid">
        <article className="metric-card">
          <div className="metric-top">
            <span>MATCHING AUDIT EVENTS</span>
            <span className="metric-icon">
              <Icon name="audit" />
            </span>
          </div>
          <strong className="metric-text" data-testid="platform-audit-total">
            {isLoading && !auditResponse ? "Loading…" : total.toLocaleString()}
          </strong>
          <p>
            Source: <code>GET /api/v1/platform/audit-events</code>
            {activeFilterCount > 0
              ? ` · ${activeFilterCount} active backend filter${activeFilterCount === 1 ? "" : "s"}`
              : " · Unfiltered within authorized scope"}
          </p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span>AUTHORIZED OVERSIGHT SCOPE</span>
            <span className="metric-icon">
              <Icon name="shield" />
            </span>
          </div>
          <strong className="metric-text" data-testid="platform-audit-scope">
            {actor.scopeType === "TENANT"
              ? `Tenant Scope (${actor.tenantScopeIds.length})`
              : "Platform Global Scope"}
          </strong>
          <p>
            {formatPlatformRoleLabel(actor.role)} · Server-enforced{" "}
            <code>VIEW</code> R+S+P boundary
          </p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span>PRIVACY &amp; SECRET MASKING</span>
            <span className="metric-icon">
              <Icon name="lock" />
            </span>
          </div>
          <strong className="metric-text">Enforced · [MASKED]</strong>
          <p>
            Credentials, tokens, emails, IPs and customer-private notes remain
            redacted server-side (D-044 / v1.6.1)
          </p>
        </article>
      </div>

      <section
        className="surface audit-oversight-surface"
        data-testid="platform-audit-surface"
      >
        <div className="surface-toolbar">
          <div>
            <h2>Append-only platform &amp; tenant audit ledger</h2>
            <p>
              Real-time governance query across platform, customer and system
              domains within your server-resolved operator scope.
            </p>
          </div>
          <div className="toolbar-actions">
            <span
              className="status-pill tone-ready"
              data-testid="platform-audit-live-badge"
            >
              Live API · Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void loadAuditEvents(appliedQuery)}
              disabled={isLoading}
              data-testid="platform-audit-refresh"
            >
              <Icon
                name="refresh"
                className={isLoading ? "spin-icon" : undefined}
              />
              <span>{isLoading ? "Refreshing…" : "Refresh"}</span>
            </button>
          </div>
        </div>

        <form
          className="audit-filter-panel"
          onSubmit={handleApplyFilters}
          data-testid="platform-audit-filter-form"
        >
          <div className="audit-filter-grid">
            <label className="form-field audit-filter-field">
              Tenant scope
              <select
                name="tenantId"
                value={tenantSelect}
                onChange={(e) => setTenantSelect(e.target.value)}
                data-testid="platform-audit-filter-tenant"
              >
                <option value="">
                  {actor.scopeType === "TENANT"
                    ? `All assigned tenants (${actor.tenantScopeIds.length})`
                    : "All tenants & global platform events"}
                </option>
                {tenantOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
                {actor.scopeType === "PLATFORM" && (
                  <option value={CUSTOM_TENANT_OPTION}>
                    Custom tenant UUID…
                  </option>
                )}
              </select>
            </label>

            {actor.scopeType === "PLATFORM" &&
              tenantSelect === CUSTOM_TENANT_OPTION && (
                <label className="form-field audit-filter-field">
                  Tenant UUID
                  <input
                    type="text"
                    name="customTenantId"
                    value={customTenantId}
                    onChange={(e) => setCustomTenantId(e.target.value)}
                    placeholder="00000000-0000-4000-8000-000000000000"
                    data-testid="platform-audit-custom-tenant-input"
                  />
                </label>
              )}

            <label className="form-field audit-filter-field">
              Actor domain
              <select
                name="actorDomain"
                value={actorDomainInput}
                onChange={(e) =>
                  setActorDomainInput(e.target.value as "" | ActorDomain)
                }
                data-testid="platform-audit-filter-actor-domain"
              >
                <option value="">All actor domains</option>
                {PLATFORM_AUDIT_ACTOR_DOMAINS.map((domain) => (
                  <option key={domain} value={domain}>
                    {domain}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field audit-filter-field">
              Outcome
              <select
                name="outcome"
                value={outcomeInput}
                onChange={(e) =>
                  setOutcomeInput(e.target.value as "" | AuditOutcome)
                }
                data-testid="platform-audit-filter-outcome"
              >
                <option value="">All outcomes</option>
                {PLATFORM_AUDIT_OUTCOMES.map((outcome) => (
                  <option key={outcome} value={outcome}>
                    {outcome}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field audit-filter-field">
              Event type / action
              <input
                type="text"
                name="action"
                maxLength={120}
                value={actionInput}
                onChange={(e) => setActionInput(e.target.value)}
                placeholder="e.g. TENANT_PROVISIONED"
                data-testid="platform-audit-filter-action"
              />
            </label>

            <label className="form-field audit-filter-field">
              Resource type
              <input
                type="text"
                name="resourceType"
                maxLength={80}
                value={resourceTypeInput}
                onChange={(e) => setResourceTypeInput(e.target.value)}
                placeholder="e.g. Tenant, OperationalIncident"
                data-testid="platform-audit-filter-resource-type"
              />
            </label>

            <label className="form-field audit-filter-field">
              From (local time)
              <input
                type="datetime-local"
                name="from"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
                data-testid="platform-audit-filter-from"
              />
            </label>

            <label className="form-field audit-filter-field">
              To (local time)
              <input
                type="datetime-local"
                name="to"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                data-testid="platform-audit-filter-to"
              />
            </label>

            <label className="form-field audit-filter-field">
              Rows per page
              <select
                name="pageSize"
                value={pageSizeInput}
                onChange={(e) =>
                  setPageSizeInput(Number.parseInt(e.target.value, 10) || 20)
                }
                data-testid="platform-audit-filter-page-size"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} events
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="audit-filter-actions">
            <span className="audit-filter-hint">
              Filters execute directly against{" "}
              <code>GET /api/v1/platform/audit-events</code> (exact{" "}
              <code>action</code> and <code>resourceType</code> match).
            </span>
            <div className="toolbar-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={handleResetFilters}
                disabled={isLoading}
                data-testid="platform-audit-reset-filters"
              >
                Reset filters
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={isLoading}
                data-testid="platform-audit-apply-filters"
              >
                <Icon name="search" />
                <span>Apply filters</span>
              </button>
            </div>
          </div>
        </form>

        {forbiddenResponseError && (
          <div
            className="api-error-banner audit-inline-banner"
            role="alert"
            data-testid="platform-audit-forbidden"
          >
            <div className="api-error-header">
              <Icon name="lock" />
              <strong>{forbiddenResponseError.code}</strong>
              <span className="http-code-tag">
                HTTP {forbiddenResponseError.status}
              </span>
            </div>
            <p>{forbiddenResponseError.message}</p>
            {forbiddenResponseError.traceId && (
              <p className="api-error-trace">
                Trace ID: <code>{forbiddenResponseError.traceId}</code>
              </p>
            )}
            <div className="audit-banner-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={handleResetFilters}
                data-testid="platform-audit-reset-after-forbidden"
              >
                Reset scope filter
              </button>
            </div>
          </div>
        )}

        {loadError && !forbiddenResponseError && (
          <div
            className="api-error-banner audit-inline-banner"
            role="alert"
            data-testid="platform-audit-error"
          >
            <div className="api-error-header">
              <Icon name="error" />
              <strong>{loadError.code}</strong>
              {loadError.status > 0 && (
                <span className="http-code-tag">HTTP {loadError.status}</span>
              )}
            </div>
            <p>{loadError.message}</p>
            {loadError.traceId && (
              <p className="api-error-trace">
                Trace ID: <code>{loadError.traceId}</code>
              </p>
            )}
            <div className="audit-banner-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => void loadAuditEvents(appliedQuery)}
                disabled={isLoading}
                data-testid="platform-audit-retry"
              >
                <Icon name="refresh" />
                <span>Retry request</span>
              </button>
            </div>
          </div>
        )}

        <div className="table-wrap audit-table-wrap">
          {isLoading && items.length === 0 ? (
            <div
              className="empty-state"
              role="status"
              data-testid="platform-audit-loading"
            >
              <div className="empty-icon">
                <Icon name="refresh" className="spin-icon" />
              </div>
              <h3>Loading platform audit events…</h3>
              <p>
                Querying <code>GET /api/v1/platform/audit-events</code> with
                your verified PlatformOperator session and scope constraints.
              </p>
            </div>
          ) : !loadError && items.length === 0 ? (
            <div className="empty-state" data-testid="platform-audit-empty">
              <div className="empty-icon">
                <Icon name="audit" />
              </div>
              <h3>No matching audit events</h3>
              <p>
                {activeFilterCount > 0
                  ? "No persisted AuditEvent records matched the active backend filter criteria within your authorized scope."
                  : "No persisted AuditEvent records are available in your authorized platform scope yet."}
              </p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleResetFilters}
                >
                  Clear active filters
                </button>
              )}
            </div>
          ) : items.length > 0 ? (
            <table
              className="audit-events-table"
              data-testid="platform-audit-table"
            >
              <thead>
                <tr>
                  <th>TIMESTAMP (UTC)</th>
                  <th>EVENT / ACTION</th>
                  <th>OUTCOME</th>
                  <th>ACTOR</th>
                  <th>TENANT / SCOPE</th>
                  <th>RESOURCE</th>
                  <th>METADATA</th>
                </tr>
              </thead>
              <tbody>
                {items.map((event) => {
                  const ts = formatUtcTimestamp(event.occurredAt);
                  const actorInfo = describeEventActor(event);
                  const metadataKeys = event.metadata
                    ? Object.keys(event.metadata)
                    : [];
                  const hasRedacted = containsMaskedValue(event.metadata);
                  const isSelected = selectedEvent?.id === event.id;

                  return (
                    <tr
                      key={event.id}
                      className={isSelected ? "audit-row-selected" : undefined}
                      data-testid={`platform-audit-row-${event.id}`}
                    >
                      <td>
                        <div className="audit-cell-stack">
                          <strong>{ts.primary}</strong>
                          <small>
                            <code>{event.id.slice(0, 8)}…</code>
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="audit-cell-stack">
                          <code className="audit-action-code">
                            {event.action}
                          </code>
                          {event.reason && (
                            <small className="audit-reason-snippet">
                              {event.reason}
                            </small>
                          )}
                          <small>
                            Corr:{" "}
                            <code>{event.correlationId.slice(0, 12)}</code>
                          </small>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${outcomePillTone(event.outcome)}`}
                        >
                          {event.outcome}
                        </span>
                      </td>
                      <td>
                        <div className="audit-cell-stack">
                          <span
                            className={`status-pill audit-domain-pill ${domainPillTone(event.actorDomain)}`}
                          >
                            {event.actorDomain}
                          </span>
                          <small>
                            <code>{actorInfo.identifier}</code>
                          </small>
                        </div>
                      </td>
                      <td>{renderTenantScopeCell(event)}</td>
                      <td>
                        <div className="audit-cell-stack">
                          <strong>{event.resourceType}</strong>
                          <small>
                            <code>{event.resourceId ?? "—"}</code>
                          </small>
                        </div>
                      </td>
                      <td>
                        <div className="audit-metadata-cell">
                          <span className="count-label">
                            {metadataKeys.length} FIELD
                            {metadataKeys.length === 1 ? "" : "S"}
                          </span>
                          {hasRedacted && (
                            <span
                              className="status-pill tone-degraded audit-redacted-badge"
                              title="Sensitive or customer-private fields masked by backend"
                            >
                              [MASKED]
                            </span>
                          )}
                          <button
                            type="button"
                            className="secondary-button audit-inspect-button"
                            aria-expanded={isSelected}
                            onClick={() => setSelectedEventId(event.id)}
                            data-testid={`platform-audit-inspect-${event.id}`}
                          >
                            {isSelected ? "Inspecting" : "Inspect"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </div>

        <footer
          className="surface-foot audit-pagination-bar"
          data-testid="platform-audit-pagination"
        >
          <span data-testid="platform-audit-range-summary">
            {total === 0
              ? "0 matching audit events"
              : `Showing ${rangeStart}–${rangeEnd} of ${total.toLocaleString()} audit events`}
          </span>
          <div className="audit-pagination-controls">
            <span>
              Page <strong>{currentPage}</strong> of{" "}
              <strong>{totalPages}</strong>
            </span>
            <button
              type="button"
              className="secondary-button audit-page-button"
              disabled={isLoading || currentPage <= 1}
              onClick={() => handlePageChange(currentPage - 1)}
              data-testid="platform-audit-prev-page"
            >
              Previous
            </button>
            <button
              type="button"
              className="secondary-button audit-page-button"
              disabled={isLoading || currentPage >= totalPages}
              onClick={() => handlePageChange(currentPage + 1)}
              data-testid="platform-audit-next-page"
            >
              Next
            </button>
          </div>
        </footer>
      </section>

      {selectedEvent && (
        <section
          className="surface audit-inspector-surface"
          data-testid="platform-audit-inspector"
        >
          <div className="surface-toolbar">
            <div>
              <h2>
                Audit event inspector · <code>{selectedEvent.action}</code>
              </h2>
              <p>
                Event ID <code>{selectedEvent.id}</code> · Correlation ID{" "}
                <code>{selectedEvent.correlationId}</code>
              </p>
            </div>
            <span
              className={`status-pill ${outcomePillTone(selectedEvent.outcome)}`}
            >
              {selectedEvent.outcome}
            </span>
          </div>

          <div className="audit-inspector-body">
            <div className="audit-inspector-grid">
              <div className="health-tile">
                <span>OCCURRED AT (ISO UTC)</span>
                <strong>{selectedEvent.occurredAt}</strong>
                <small>Immutable server timestamp</small>
              </div>
              <div className="health-tile">
                <span>ACTOR IDENTITY ({selectedEvent.actorDomain})</span>
                <strong>
                  <code>{describeEventActor(selectedEvent).identifier}</code>
                </strong>
                <small>
                  {describeEventActor(selectedEvent).secondary ?? "Server-derived"}
                </small>
              </div>
              <div className="health-tile">
                <span>TENANT &amp; ORGANIZATION SCOPE</span>
                <strong>
                  <code>{selectedEvent.tenantId ?? "GLOBAL"}</code>
                </strong>
                <small>
                  Org: <code>{selectedEvent.organizationId ?? "GLOBAL"}</code>
                </small>
              </div>
              <div className="health-tile">
                <span>TARGET RESOURCE</span>
                <strong>{selectedEvent.resourceType}</strong>
                <small>
                  ID: <code>{selectedEvent.resourceId ?? "—"}</code>
                </small>
              </div>
            </div>

            {selectedEvent.reason && (
              <div className="audit-reason-box">
                <span>RECORDED REASON</span>
                <p>{selectedEvent.reason}</p>
              </div>
            )}

            <div className="audit-metadata-box">
              <div className="audit-metadata-header">
                <span>SANITIZED METADATA PAYLOAD</span>
                <small>
                  Secrets, credentials, emails, IPs and customer-private
                  notes/comments/filenames are masked as{" "}
                  <code>[MASKED]</code> by the API.
                </small>
              </div>
              <pre data-testid="platform-audit-inspector-metadata">
                {selectedEvent.metadata &&
                Object.keys(selectedEvent.metadata).length > 0
                  ? JSON.stringify(selectedEvent.metadata, null, 2)
                  : "{}"}
              </pre>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
