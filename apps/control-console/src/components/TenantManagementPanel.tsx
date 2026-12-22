import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, JSX } from "react";
import type {
  PlanVersionSummaryDto,
  ResolvedPlatformActorContext,
  TenantLifecycleState,
  TenantSubscriptionEligibilityResponseDto,
  TenantSummaryDto,
  TenantSuspensionReason,
} from "@nuweraa/shared";
import {
  TENANT_SUSPENSION_REASONS,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  createAndProvisionTenant,
  getTenantSubscriptionEligibility,
  isSessionInvalidationErrorCode,
  listPlatformPlans,
  listPlatformTenants,
  requestPlatformTenantDeletion,
  transitionPlatformTenantLifecycle,
  type ParsedApiError,
  type ProvisionedTenantResultDto,
} from "../api";
import { Icon } from "./Icons";

type TenantFilterStatus = "ALL" | TenantLifecycleState;

function lifecyclePillTone(state: TenantLifecycleState): string {
  switch (state) {
    case "ACTIVE":
      return "tone-ready";
    case "SUSPENDED":
    case "PROVISIONING":
    case "PENDING":
      return "tone-degraded";
    case "DEACTIVATED":
      return "tone-unavailable";
    default:
      return "tone-neutral";
  }
}

function toParsedError(err: unknown, fallback: string): ParsedApiError {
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
    code: "NETWORK_OR_UNCONFIRMED_ERROR",
    message: err instanceof Error ? err.message : fallback,
  };
}

export function TenantManagementPanel({
  actor,
  createOpen,
  onCloseCreate,
  onSessionInvalidated,
}: {
  readonly actor: ResolvedPlatformActorContext;
  readonly createOpen: boolean;
  readonly onCloseCreate: () => void;
  readonly onSessionInvalidated: (err: ParsedApiError) => void;
}): JSX.Element {
  const [tenants, setTenants] = useState<readonly TenantSummaryDto[]>([]);
  const [plans, setPlans] = useState<readonly PlanVersionSummaryDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>("");
  const [tenantStatus, setTenantStatus] = useState<TenantFilterStatus>("ALL");

  const [tenantCode, setTenantCode] = useState<string>("");
  const [contactEmail, setContactEmail] = useState<string>("");
  const [organizationName, setOrganizationName] = useState<string>("");
  const [timezone, setTimezone] = useState<string>("Asia/Colombo");
  const [industry, setIndustry] = useState<string>("");
  const [initialSuperAdminEmail, setInitialSuperAdminEmail] = useState<string>("");
  const [selectedPlanVersionId, setSelectedPlanVersionId] = useState<string>("");
  const [submittingCreate, setSubmittingCreate] = useState<boolean>(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [provisionedResult, setProvisionedResult] =
    useState<ProvisionedTenantResultDto | null>(null);

  const [actionBusyTenantId, setActionBusyTenantId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [suspensionReason, setSuspensionReason] =
    useState<TenantSuspensionReason>("PLATFORM_POLICY");
  const [eligibilityByTenant, setEligibilityByTenant] = useState<
    Record<string, TenantSubscriptionEligibilityResponseDto>
  >({});

  const loadSeqRef = useRef<number>(0);
  const isSuperAdmin = actor.role === "PLATFORM_SUPER_ADMIN";

  const refreshData = useCallback(async (): Promise<void> => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [tenantRows, planRows] = await Promise.all([
        listPlatformTenants(),
        listPlatformPlans().catch(() => [] as PlanVersionSummaryDto[]),
      ]);
      if (seq !== loadSeqRef.current) return;
      setTenants(tenantRows);
      setPlans(planRows);
      if (planRows.length > 0 && !selectedPlanVersionId) {
        setSelectedPlanVersionId(planRows[0].planVersionId);
      }
    } catch (err: unknown) {
      if (seq !== loadSeqRef.current) return;
      const parsed = toParsedError(err, "Unable to load platform tenants.");
      if (isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
        return;
      }
      setLoadError(`${parsed.code}: ${parsed.message}`);
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, [onSessionInvalidated, selectedPlanVersionId]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (tenantStatus !== "ALL" && t.lifecycleState !== tenantStatus) {
        return false;
      }
      if (!q) return true;
      return (
        t.displayName.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [tenants, search, tenantStatus]);

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!isSuperAdmin || submittingCreate) return;
    setSubmittingCreate(true);
    setCreateError(null);
    setActionSuccess(null);
    try {
      const result = await createAndProvisionTenant({
        tenantCode: tenantCode.trim(),
        contactEmail: contactEmail.trim(),
        organizationName: organizationName.trim(),
        ...(timezone.trim() ? { timezone: timezone.trim() } : {}),
        ...(industry.trim() ? { industry: industry.trim() } : {}),
        ...(initialSuperAdminEmail.trim()
          ? { initialSuperAdminEmail: initialSuperAdminEmail.trim() }
          : {}),
      });
      setProvisionedResult(result);
      setActionSuccess(
        `Provisioned tenant "${result.tenant.code}" (${result.tenant.lifecycleState}) and organization "${result.organization.name}". Invitation status: ${result.invitationDeliveryStatus}.`,
      );
      setTenantCode("");
      setContactEmail("");
      setOrganizationName("");
      setIndustry("");
      setInitialSuperAdminEmail("");
      onCloseCreate();
      await refreshData();
    } catch (err: unknown) {
      const parsed = toParsedError(err, "Unable to provision tenant.");
      if (isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
        return;
      }
      setCreateError(`${parsed.code}: ${parsed.message}`);
    } finally {
      setSubmittingCreate(false);
    }
  }

  async function handleLifecycleTransition(
    tenant: TenantSummaryDto,
    targetState: TenantLifecycleState,
  ): Promise<void> {
    if (!isSuperAdmin || actionBusyTenantId) return;
    setActionBusyTenantId(tenant.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await transitionPlatformTenantLifecycle(tenant.id, {
        targetState,
        ...(targetState === "SUSPENDED" ? { suspensionReason } : {}),
        reason: `Control Console transition ${tenant.lifecycleState} -> ${targetState}`,
      });
      setActionSuccess(
        `Tenant "${updated.code}" transitioned to ${updated.lifecycleState}.`,
      );
      await refreshData();
    } catch (err: unknown) {
      const parsed = toParsedError(err, "Unable to transition tenant lifecycle.");
      if (isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
        return;
      }
      setActionError(`${parsed.code}: ${parsed.message}`);
    } finally {
      setActionBusyTenantId(null);
    }
  }

  async function handleRequestDeletion(tenant: TenantSummaryDto): Promise<void> {
    if (!isSuperAdmin || actionBusyTenantId) return;
    setActionBusyTenantId(tenant.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      const req = await requestPlatformTenantDeletion(tenant.id, {
        reason: `Control Console deletion request for deactivated tenant ${tenant.code}`,
      });
      setActionSuccess(
        `Deletion request ${req.id} recorded with execution gate ${req.executionGate} (D-035).`,
      );
    } catch (err: unknown) {
      const parsed = toParsedError(err, "Unable to submit deletion request.");
      if (isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
        return;
      }
      setActionError(`${parsed.code}: ${parsed.message}`);
    } finally {
      setActionBusyTenantId(null);
    }
  }

  async function handleCheckEligibility(tenantId: string): Promise<void> {
    setActionError(null);
    try {
      const res = await getTenantSubscriptionEligibility(tenantId);
      setEligibilityByTenant((prev) => ({ ...prev, [tenantId]: res }));
    } catch (err: unknown) {
      const parsed = toParsedError(err, "Unable to check subscription eligibility.");
      if (isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
        return;
      }
      setActionError(`${parsed.code}: ${parsed.message}`);
    }
  }

  return (
    <>
      <section className="surface tenant-surface" data-testid="platform-tenant-directory">
        <div className="surface-toolbar">
          <div>
            <h2>Tenant directory</h2>
            <p>Live platform tenant lifecycle &amp; D-042/D-035 governance</p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <span className="status-pill tone-ready" data-testid="tenants-live-badge">
              Live API · {tenants.length} tenant{tenants.length === 1 ? "" : "s"}
            </span>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void refreshData()}
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        {actionSuccess && (
          <div className="inline-notice" role="status" data-testid="tenant-action-success">
            {actionSuccess}
          </div>
        )}

        {provisionedResult && (
          <div className="inline-notice" role="status" data-testid="tenant-provisioned-summary">
            <strong>Last Provisioned:</strong> Tenant <code>{provisionedResult.tenant.code}</code> (
            <code>{provisionedResult.tenant.id}</code>) · Org{" "}
            <code>{provisionedResult.organization.name}</code> · Invitation:{" "}
            <code>{provisionedResult.invitationDeliveryStatus}</code>
            {provisionedResult.initialSuperAdminInvitation
              ? ` (${provisionedResult.initialSuperAdminInvitation.email})`
              : ""}
          </div>
        )}

        {(loadError || actionError) && (
          <div className="api-error-banner" role="alert" data-testid="tenant-action-error">
            <div className="api-error-header">
              <Icon name="error" />
              <strong>Tenant operation error</strong>
            </div>
            <p>{loadError ?? actionError}</p>
          </div>
        )}

        <div className="filter-row">
          <label className="search-field">
            <Icon name="search" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tenant name, code, or ID"
              data-testid="tenant-search-input"
            />
          </label>
          <label className="select-wrap">
            <span className="sr-only">Filter by lifecycle status</span>
            <select
              value={tenantStatus}
              onChange={(event) =>
                setTenantStatus(event.target.value as TenantFilterStatus)
              }
              data-testid="tenant-lifecycle-filter"
            >
              <option value="ALL">All lifecycle states</option>
              <option value="PENDING">Pending</option>
              <option value="PROVISIONING">Provisioning</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="DEACTIVATED">Deactivated</option>
            </select>
          </label>
          {isSuperAdmin && (
            <label className="select-wrap">
              <span className="sr-only">Suspension reason</span>
              <select
                value={suspensionReason}
                onChange={(event) =>
                  setSuspensionReason(event.target.value as TenantSuspensionReason)
                }
                aria-label="Default suspension reason"
              >
                {TENANT_SUSPENSION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    Suspend reason: {r}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="table-wrap">
          {filteredTenants.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <Icon name="tenants" />
              </div>
              <h3>{loading ? "Loading tenants…" : "No matching tenants"}</h3>
              <p>
                {loading
                  ? "Fetching authorized tenant records from GET /api/v1/platform/tenants."
                  : "Create a new tenant using the button above or adjust your search/lifecycle filter."}
              </p>
            </div>
          ) : (
            <table data-testid="platform-tenants-table">
              <thead>
                <tr>
                  <th>TENANT</th>
                  <th>CODE</th>
                  <th>LIFECYCLE</th>
                  <th>CREATED</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredTenants.map((tenant) => {
                  const busy = actionBusyTenantId === tenant.id;
                  const eligibility = eligibilityByTenant[tenant.id];
                  return (
                    <tr key={tenant.id} data-testid={`tenant-row-${tenant.code}`}>
                      <td>
                        <strong>{tenant.displayName}</strong>
                        <div>
                          <small>
                            <code>{tenant.id}</code>
                          </small>
                        </div>
                        {eligibility && (
                          <div>
                            <small>
                              Billing: <code>{eligibility.accessMode}</code> (
                              {eligibility.eligibility.billingState})
                            </small>
                          </div>
                        )}
                      </td>
                      <td>
                        <code>{tenant.code}</code>
                      </td>
                      <td>
                        <span className={`status-pill ${lifecyclePillTone(tenant.lifecycleState)}`}>
                          {tenant.lifecycleState}
                        </span>
                      </td>
                      <td>
                        <small>{new Date(tenant.createdAt).toLocaleDateString()}</small>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => void handleCheckEligibility(tenant.id)}
                          >
                            Eligibility
                          </button>
                          {isSuperAdmin && tenant.lifecycleState === "PROVISIONING" && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() =>
                                void handleLifecycleTransition(tenant, "ACTIVE")
                              }
                            >
                              Activate
                            </button>
                          )}
                          {isSuperAdmin && tenant.lifecycleState === "ACTIVE" && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() =>
                                void handleLifecycleTransition(tenant, "SUSPENDED")
                              }
                            >
                              Suspend
                            </button>
                          )}
                          {isSuperAdmin && tenant.lifecycleState === "SUSPENDED" && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() =>
                                void handleLifecycleTransition(tenant, "ACTIVE")
                              }
                            >
                              Restore
                            </button>
                          )}
                          {isSuperAdmin && tenant.lifecycleState !== "DEACTIVATED" && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() =>
                                void handleLifecycleTransition(tenant, "DEACTIVATED")
                              }
                            >
                              Deactivate
                            </button>
                          )}
                          {isSuperAdmin && tenant.lifecycleState === "DEACTIVATED" && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={busy}
                              onClick={() => void handleRequestDeletion(tenant)}
                            >
                              Request deletion (D-035)
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="surface-foot">
          <span>
            Tenant lifecycle: PENDING → PROVISIONING → ACTIVE → SUSPENDED → DEACTIVATED
          </span>
          <span>Authenticated role: {actor.role}</span>
        </div>
      </section>

      {createOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onCloseCreate();
          }}
        >
          <section
            className="create-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-title"
            data-testid="create-tenant-modal"
          >
            <div className="panel-heading">
              <div>
                <p className="eyebrow">TENANT MANAGEMENT · DEMO 04</p>
                <h2 id="create-title">Create &amp; provision tenant</h2>
                <p>Provisions Tenant, primary Organization (D-032), and initial Super Admin invitation.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close create tenant panel"
                onClick={onCloseCreate}
              >
                <Icon name="close" />
              </button>
            </div>

            {createError && (
              <div className="api-error-banner" role="alert" data-testid="create-tenant-error">
                <div className="api-error-header">
                  <Icon name="error" />
                  <strong>Provisioning failed</strong>
                </div>
                <p>{createError}</p>
              </div>
            )}

            <form onSubmit={(e) => void handleCreateSubmit(e)}>
              <label className="form-field">
                Unique tenant code
                <input
                  name="tenantCode"
                  value={tenantCode}
                  onChange={(e) => setTenantCode(e.target.value)}
                  placeholder="e.g. lanka-retail-01"
                  required
                  data-testid="create-tenant-code"
                />
              </label>
              <label className="form-field">
                Tenant contact email
                <input
                  name="contactEmail"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="contact@organization.com"
                  required
                  data-testid="create-tenant-contact-email"
                />
              </label>
              <label className="form-field">
                Primary organization name
                <input
                  name="organizationName"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Enter organization name"
                  required
                  data-testid="create-tenant-org-name"
                />
              </label>
              <label className="form-field">
                Timezone
                <input
                  name="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Asia/Colombo"
                />
              </label>
              <label className="form-field">
                Industry (optional)
                <input
                  name="industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Retail & Supermarket"
                />
              </label>
              <div className="form-section-heading">
                Initial customer administrator
              </div>
              <label className="form-field">
                Customer Super Admin email
                <input
                  name="initialSuperAdminEmail"
                  type="email"
                  value={initialSuperAdminEmail}
                  onChange={(e) => setInitialSuperAdminEmail(e.target.value)}
                  placeholder="admin@organization.com"
                  required
                  data-testid="create-tenant-admin-email"
                />
                <small className="field-help">
                  A single-use invitation is dispatched via AuthOutbox. Raw tokens are never
                  returned in HTTP responses.
                </small>
              </label>
              <div className="form-section-heading">Configured plan catalog (D-040)</div>
              <label className="form-field">
                Plan catalog reference
                <select
                  name="planVersionId"
                  value={selectedPlanVersionId}
                  onChange={(e) => setSelectedPlanVersionId(e.target.value)}
                >
                  {plans.length === 0 ? (
                    <option value="">No active plan versions seeded yet</option>
                  ) : (
                    plans.map((p) => (
                      <option key={p.planVersionId} value={p.planVersionId}>
                        {p.displayName} ({p.planCode} · v{p.versionNo} ·{" "}
                        {p.trialDays}-day trial)
                      </option>
                    ))
                  )}
                </select>
              </label>
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={onCloseCreate}
                  disabled={submittingCreate}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submittingCreate || !isSuperAdmin}
                  data-testid="create-tenant-submit"
                >
                  {submittingCreate ? "Provisioning…" : "Create & provision tenant"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
