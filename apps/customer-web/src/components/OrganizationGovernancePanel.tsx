import { useCallback, useEffect, useRef, useState, type FormEvent, type JSX } from "react";
import type {
  OrganizationContextDto,
  OrganizationUnitNodeDto,
  TeamScopeDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  createCustomerOrganizationUnit,
  createCustomerTeam,
  getCustomerOrganizationContext,
  type CustomerActorView,
} from "../api";
import { hasPermission, isTenantSuspended } from "../navigation";
import { Icon } from "./Icons";

interface LoadState {
  readonly loading: boolean;
  readonly organization: OrganizationContextDto | null;
  readonly units: readonly OrganizationUnitNodeDto[];
  readonly teams: readonly TeamScopeDto[];
  readonly error: string | null;
  readonly apiPendingMerge: boolean;
  readonly suspendedRestricted: boolean;
}

export function OrganizationGovernancePanel({
  actor,
}: {
  readonly actor: CustomerActorView;
}): JSX.Element {
  const suspended = isTenantSuspended(actor);
  const canCreateOu =
    actor.role === "SUPER_ADMIN" &&
    hasPermission(actor.permissionCodes, "ADMINISTER") &&
    !suspended;
  const canCreateTeam =
    (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") &&
    hasPermission(actor.permissionCodes, "CREATE") &&
    !suspended;

  const [state, setState] = useState<LoadState>({
    loading: !suspended,
    organization: null,
    units: [],
    teams: [],
    error: null,
    apiPendingMerge: false,
    suspendedRestricted: suspended,
  });

  const [ouName, setOuName] = useState("");
  const [ouType, setOuType] = useState("BRANCH");
  const [parentUnitId, setParentUnitId] = useState("");
  const [ouSubmitting, setOuSubmitting] = useState(false);

  const [teamName, setTeamName] = useState("");
  const [teamUnitId, setTeamUnitId] = useState("");
  const [teamSubmitting, setTeamSubmitting] = useState(false);

  const [mutationFeedback, setMutationFeedback] = useState<{
    readonly kind: "success" | "error";
    readonly message: string;
  } | null>(null);

  const loadSeqRef = useRef(0);
  const loadedOrgIdRef = useRef<string | null>(null);

  const loadHierarchy = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const expectedOrgId = actor.organizationId;
    if (suspended) {
      loadedOrgIdRef.current = null;
      setState({
        loading: false,
        organization: null,
        units: [],
        teams: [],
        error: null,
        apiPendingMerge: false,
        suspendedRestricted: true,
      });
      return;
    }
    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
      apiPendingMerge: false,
      suspendedRestricted: false,
    }));
    try {
      const ctx = await getCustomerOrganizationContext();
      if (seq !== loadSeqRef.current) return;
      if (ctx.organization.id !== expectedOrgId) {
        loadedOrgIdRef.current = null;
        setOuName("");
        setTeamName("");
        setParentUnitId("");
        setTeamUnitId("");
        setState({
          loading: false,
          organization: null,
          units: [],
          teams: [],
          error:
            "Active session organization changed while loading. Refresh your session before making governance changes.",
          apiPendingMerge: false,
          suspendedRestricted: false,
        });
        return;
      }
      loadedOrgIdRef.current = ctx.organization.id;
      const validUnitIds = new Set(ctx.organizationUnits.map((u) => u.id));
      setState({
        loading: false,
        organization: ctx.organization,
        units: ctx.organizationUnits,
        teams: ctx.teams,
        error: null,
        apiPendingMerge: false,
        suspendedRestricted: false,
      });
      setParentUnitId((prev) => (prev && validUnitIds.has(prev) ? prev : ""));
      setTeamUnitId((prev) =>
        prev && validUnitIds.has(prev) ? prev : (ctx.organizationUnits[0]?.id ?? ""),
      );
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      loadedOrgIdRef.current = null;
      const isNotFound = err instanceof ApiRequestError && err.status === 404;
      const isSuspendedError =
        err instanceof ApiRequestError && err.code === "TENANT_SUSPENDED_READ_ONLY";
      setState({
        loading: false,
        organization: null,
        units: [],
        teams: [],
        error: isSuspendedError
          ? null
          : err instanceof Error
            ? err.message
            : "Failed to load organization hierarchy.",
        apiPendingMerge: isNotFound,
        suspendedRestricted: isSuspendedError,
      });
    }
  }, [actor.organizationId, suspended]);

  useEffect(() => {
    setOuName("");
    setTeamName("");
    setParentUnitId("");
    setTeamUnitId("");
    setMutationFeedback(null);
    loadedOrgIdRef.current = null;
    void loadHierarchy();
  }, [loadHierarchy]);

  async function handleCreateOu(event: FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = ouName.trim();
    if (!trimmed) {
      setMutationFeedback({ kind: "error", message: "Organization unit name is required." });
      return;
    }
    if (
      !state.organization ||
      state.organization.id !== actor.organizationId ||
      loadedOrgIdRef.current !== actor.organizationId
    ) {
      setOuName("");
      setParentUnitId("");
      setMutationFeedback({
        kind: "error",
        message: "Organization context changed. Reloaded hierarchy; please review and retry.",
      });
      void loadHierarchy();
      return;
    }
    setOuSubmitting(true);
    setMutationFeedback(null);
    try {
      const created = await createCustomerOrganizationUnit({
        name: trimmed,
        unitType: ouType.trim() || undefined,
        parentUnitId: parentUnitId || null,
      });
      setOuName("");
      setMutationFeedback({
        kind: "success",
        message: `Created organization unit "${created.name}".`,
      });
      await loadHierarchy();
    } catch (err) {
      const isApiRejection = err instanceof ApiRequestError;
      setMutationFeedback({
        kind: "error",
        message: isApiRejection
          ? err.message
          : "Request could not be confirmed — refresh the hierarchy to verify before retrying.",
      });
    } finally {
      setOuSubmitting(false);
    }
  }

  async function handleCreateTeam(event: FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = teamName.trim();
    if (!trimmed) {
      setMutationFeedback({ kind: "error", message: "Team name is required." });
      return;
    }
    if (!teamUnitId) {
      setMutationFeedback({
        kind: "error",
        message: "Select a parent organization unit for the team.",
      });
      return;
    }
    if (
      !state.organization ||
      state.organization.id !== actor.organizationId ||
      loadedOrgIdRef.current !== actor.organizationId
    ) {
      setTeamName("");
      setTeamUnitId("");
      setMutationFeedback({
        kind: "error",
        message: "Organization context changed. Reloaded hierarchy; please review and retry.",
      });
      void loadHierarchy();
      return;
    }
    setTeamSubmitting(true);
    setMutationFeedback(null);
    try {
      const created = await createCustomerTeam({
        name: trimmed,
        organizationUnitId: teamUnitId,
      });
      setTeamName("");
      setMutationFeedback({
        kind: "success",
        message: `Created team "${created.name}".`,
      });
      await loadHierarchy();
    } catch (err) {
      const isApiRejection = err instanceof ApiRequestError;
      setMutationFeedback({
        kind: "error",
        message: isApiRejection
          ? err.message
          : "Request could not be confirmed — refresh the hierarchy to verify before retrying.",
      });
    } finally {
      setTeamSubmitting(false);
    }
  }

  const unitNameById = new Map(state.units.map((u) => [u.id, u.name]));

  return (
    <div className="content-stack" data-testid="customer-organization-panel">
      <section className="surface" aria-labelledby="org-governance-heading">
        <div className="surface-toolbar">
          <div className="toolbar-title-group">
            <span className="section-icon-box">
              <Icon name="organization" />
            </span>
            <div>
              <h2 id="org-governance-heading">Organization &amp; Hierarchy Governance</h2>
              <p>
                Member 01 Customer Super Admin interface bound to server-derived tenant and
                organization scope (<code>/api/v1/customer/organization</code>).
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <span className="status-pill tone-neutral" data-testid="org-preview-status-pill">
              Preview · Pending Gate Acceptance
            </span>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void loadHierarchy()}
              disabled={state.loading || ouSubmitting || teamSubmitting || suspended}
            >
              {state.loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {state.suspendedRestricted && (
          <div className="gated-notice-box" role="status" data-testid="org-d033-restricted-state">
            <Icon name="lock" />
            <div>
              <strong>D-033 Suspended Tenant · Governance Access Restricted</strong>
              <p>
                Organization hierarchy reads and mutations are disabled while the tenant lifecycle
                state is <code>SUSPENDED</code>. Read-only KPI and data quality views remain
                accessible.
              </p>
            </div>
          </div>
        )}

        {state.loading && (
          <div className="gated-notice-box" role="status" data-testid="org-loading-state">
            <Icon name="clock" />
            <div>
              <strong>Loading organization hierarchy...</strong>
              <p>Fetching server-scoped Organization, OrganizationUnits, and Teams.</p>
            </div>
          </div>
        )}

        {!state.loading && state.apiPendingMerge && (
          <div className="gated-notice-box" role="status" data-testid="org-gate-pending-notice">
            <Icon name="clock" />
            <div>
              <strong>Phase B Preview · Tenancy API Not Active on Connected Backend</strong>
              <p>
                <code>/api/v1/customer/organization</code> returned HTTP 404. Full acceptance
                requires PR #80 (<code>TenancyModule</code>) and formal Database &amp;
                Authentication Handover Gate acceptance.
              </p>
            </div>
          </div>
        )}

        {!state.loading && state.error && !state.apiPendingMerge && !state.suspendedRestricted && (
          <div className="suspended-banner" role="alert" data-testid="org-error-state">
            <Icon name="warning" />
            <div>
              <strong>Unable to load organization governance data</strong>
              <p>{state.error}</p>
            </div>
          </div>
        )}

        {!state.loading && state.organization && (
          <div className="actor-detail-grid" data-testid="org-context-summary">
            <article className="detail-tile">
              <span className="detail-label">Organization</span>
              <strong>{state.organization.name}</strong>
              <small>
                Code: <code>{state.organization.code}</code> · Timezone:{" "}
                <code>{state.organization.timezone}</code>
              </small>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Tenant &amp; Lifecycle</span>
              <strong>{state.organization.tenantLifecycleState}</strong>
              <small>
                Tenant ID: <code>{state.organization.tenantId}</code>
              </small>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Organization Units</span>
              <strong>{state.units.length}</strong>
              <small>Scoped to your authorized hierarchy</small>
            </article>
            <article className="detail-tile">
              <span className="detail-label">Teams</span>
              <strong>{state.teams.length}</strong>
              <small>Active teams within authorized units</small>
            </article>
          </div>
        )}
      </section>

      {mutationFeedback && (
        <div
          className={
            mutationFeedback.kind === "error" ? "suspended-banner" : "d033-scope-callout"
          }
          role={mutationFeedback.kind === "error" ? "alert" : "status"}
          data-testid="org-mutation-feedback"
        >
          <strong>{mutationFeedback.kind === "error" ? "Action blocked" : "Saved"}:</strong>{" "}
          {mutationFeedback.message}
        </div>
      )}

      {!state.loading && !state.error && !state.apiPendingMerge && !state.suspendedRestricted && (
        <>
          <section className="surface" aria-labelledby="ou-list-heading">
            <div className="surface-toolbar">
              <div>
                <h3 id="ou-list-heading">Organization Units</h3>
                <p>Server-scoped hierarchy nodes within your organization.</p>
              </div>
              <span className="count-label">{state.units.length} unit(s)</span>
            </div>

            {state.units.length === 0 ? (
              <p data-testid="ou-empty-state">
                No organization units found in your authorized scope.
              </p>
            ) : (
              <div className="actor-detail-grid" data-testid="ou-list">
                {state.units.map((unit) => (
                  <article key={unit.id} className="detail-tile">
                    <span className="detail-label">Organization Unit</span>
                    <strong>{unit.name}</strong>
                    <small>
                      Parent:{" "}
                      {unit.parentOrganizationUnitId
                        ? unitNameById.get(unit.parentOrganizationUnitId) ??
                          unit.parentOrganizationUnitId
                        : "Root Unit"}
                    </small>
                  </article>
                ))}
              </div>
            )}

            {canCreateOu && (
              <form
                onSubmit={(e) => void handleCreateOu(e)}
                className="scope-preview-row"
                data-testid="create-ou-form"
              >
                <div>
                  <label htmlFor="ou-name-input" className="detail-label">
                    New Organization Unit Name
                  </label>
                  <input
                    id="ou-name-input"
                    type="text"
                    value={ouName}
                    onChange={(e) => setOuName(e.target.value)}
                    placeholder="e.g. Colombo Flagship Store"
                    maxLength={200}
                    disabled={ouSubmitting}
                  />
                </div>
                <div>
                  <label htmlFor="ou-type-input" className="detail-label">
                    Unit Type
                  </label>
                  <input
                    id="ou-type-input"
                    type="text"
                    value={ouType}
                    onChange={(e) => setOuType(e.target.value)}
                    placeholder="BRANCH"
                    maxLength={80}
                    disabled={ouSubmitting}
                  />
                </div>
                <div>
                  <label htmlFor="ou-parent-select" className="detail-label">
                    Parent Unit (optional)
                  </label>
                  <select
                    id="ou-parent-select"
                    value={parentUnitId}
                    onChange={(e) => setParentUnitId(e.target.value)}
                    disabled={ouSubmitting}
                  >
                    <option value="">None (Root Unit)</option>
                    {state.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <button type="submit" className="btn-primary" disabled={ouSubmitting}>
                    {ouSubmitting ? "Creating..." : "Create Unit"}
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className="surface" aria-labelledby="team-list-heading">
            <div className="surface-toolbar">
              <div>
                <h3 id="team-list-heading">Teams</h3>
                <p>Teams assigned to organization units with active Team Leader links.</p>
              </div>
              <span className="count-label">{state.teams.length} team(s)</span>
            </div>

            {state.teams.length === 0 ? (
              <p data-testid="team-empty-state">No teams found in your authorized scope.</p>
            ) : (
              <div className="actor-detail-grid" data-testid="team-list">
                {state.teams.map((team) => (
                  <article key={team.id} className="detail-tile">
                    <span className="detail-label">Team</span>
                    <strong>{team.name}</strong>
                    <small>
                      Unit: {unitNameById.get(team.organizationUnitId) ?? team.organizationUnitId} ·
                      Leader:{" "}
                      <code>{team.activeTeamLeaderUserId ?? "Unassigned"}</code>
                    </small>
                  </article>
                ))}
              </div>
            )}

            {canCreateTeam && state.units.length > 0 && (
              <form
                onSubmit={(e) => void handleCreateTeam(e)}
                className="scope-preview-row"
                data-testid="create-team-form"
              >
                <div>
                  <label htmlFor="team-name-input" className="detail-label">
                    New Team Name
                  </label>
                  <input
                    id="team-name-input"
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. POS Sales Team"
                    maxLength={150}
                    disabled={teamSubmitting}
                  />
                </div>
                <div>
                  <label htmlFor="team-unit-select" className="detail-label">
                    Organization Unit
                  </label>
                  <select
                    id="team-unit-select"
                    value={teamUnitId}
                    onChange={(e) => setTeamUnitId(e.target.value)}
                    disabled={teamSubmitting}
                  >
                    {state.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <button type="submit" className="btn-primary" disabled={teamSubmitting}>
                    {teamSubmitting ? "Creating..." : "Create Team"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </>
      )}
    </div>
  );
}
