import { useEffect, useMemo, useRef, useState, type FormEvent, type JSX } from "react";
import type {
  CustomerInvitationSummaryDto,
  CustomerMembershipViewDto,
  CustomerRole,
  CustomerUserSummaryDto,
  InvitationCreatedResponseDto,
  OrganizationUnitNodeDto,
  TeamScopeDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  createCustomerInvitation,
  fetchCustomerOrganizationUnits,
  fetchCustomerTeams,
  listCustomerInvitations,
  listCustomerMemberships,
  listCustomerUsers,
  resendCustomerInvitation,
  revokeCustomerInvitation,
  type CustomerActorView,
} from "../api";
import { formatCustomerRoleLabel, hasPermission, isTenantSuspended } from "../navigation";
import { Icon } from "./Icons";

function formatExpiry(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function allowedTargetRolesFor(role: CustomerRole): readonly CustomerRole[] {
  if (role === "SUPER_ADMIN") {
    return ["ADMIN", "TEAM_LEADER", "MEMBER"];
  }
  if (role === "ADMIN") {
    return ["TEAM_LEADER", "MEMBER"];
  }
  return [];
}

export function CustomerInvitationsPanel({
  actor,
  deliveryEnabled = false,
  organizationUnits: initialOrganizationUnits,
  teams: initialTeams,
}: {
  readonly actor: CustomerActorView;
  /**
   * Member 02 AuthOutboxService is currently an in-memory buffer with no SMTP/email provider.
   * Keep live submission gated (`false`) until outbound email delivery is connected.
   */
  readonly deliveryEnabled?: boolean;
  readonly organizationUnits?: readonly OrganizationUnitNodeDto[];
  readonly teams?: readonly TeamScopeDto[];
}): JSX.Element {
  const suspended = isTenantSuspended(actor);
  const canInvite =
    hasPermission(actor.permissionCodes, "ADMINISTER") &&
    (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") &&
    !suspended;
  const requiresScope = actor.role === "ADMIN";
  const allowedRoles = useMemo(
    () => allowedTargetRolesFor(actor.role),
    [actor.role],
  );

  const [email, setEmail] = useState("");
  const [targetRole, setTargetRole] = useState<CustomerRole>(
    allowedRoles[0] ?? "MEMBER",
  );
  const [selectedOuId, setSelectedOuId] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [loadedOus, setLoadedOus] = useState<readonly OrganizationUnitNodeDto[]>(
    initialOrganizationUnits ?? [],
  );
  const [loadedTeams, setLoadedTeams] = useState<readonly TeamScopeDto[]>(
    initialTeams ?? [],
  );
  const [submitting, setSubmitting] = useState(false);
  const [unconfirmedOutcomeLocked, setUnconfirmedOutcomeLocked] = useState(false);
  const [errorState, setErrorState] = useState<{
    readonly title: string;
    readonly message: string;
  } | null>(null);
  const [lastCreated, setLastCreated] = useState<InvitationCreatedResponseDto | null>(null);
  const [invitations, setInvitations] = useState<readonly CustomerInvitationSummaryDto[]>([]);
  const [users, setUsers] = useState<readonly CustomerUserSummaryDto[]>([]);
  const [memberships, setMemberships] = useState<readonly CustomerMembershipViewDto[]>([]);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [busyInvitationId, setBusyInvitationId] = useState<string | null>(null);

  const boundOrgIdRef = useRef<string>(actor.organizationId);
  const submitSeqRef = useRef(0);

  // Reset form state whenever server-resolved organization context or role ceiling changes.
  // Note: server-side rejection of stale cross-org SUPER_ADMIN submissions also requires
  // Member 02 to support an expected-organization check on CustomerAuthController.
  useEffect(() => {
    boundOrgIdRef.current = actor.organizationId;
    submitSeqRef.current += 1;
    setSubmitting(false);
    setUnconfirmedOutcomeLocked(false);
    setEmail("");
    setTargetRole(allowedRoles[0] ?? "MEMBER");
    setSelectedOuId("");
    setSelectedTeamId("");
    setErrorState(null);
    setLastCreated(null);
  }, [actor.organizationId, allowedRoles]);

  useEffect(() => {
    if (initialOrganizationUnits !== undefined) {
      setLoadedOus(initialOrganizationUnits);
    }
    if (initialTeams !== undefined) {
      setLoadedTeams(initialTeams);
    }
  }, [initialOrganizationUnits, initialTeams]);

  useEffect(() => {
    if (!canInvite) return;
    if (initialOrganizationUnits !== undefined && initialTeams !== undefined) return;

    let cancelled = false;
    void Promise.all([
      initialOrganizationUnits === undefined
        ? fetchCustomerOrganizationUnits().catch(() => [])
        : Promise.resolve(initialOrganizationUnits),
      initialTeams === undefined
        ? fetchCustomerTeams().catch(() => [])
        : Promise.resolve(initialTeams),
    ]).then(([ous, teams]) => {
      if (cancelled) return;
      if (initialOrganizationUnits === undefined) setLoadedOus(ous);
      if (initialTeams === undefined) setLoadedTeams(teams);
    });

    return () => {
      cancelled = true;
    };
  }, [canInvite, initialOrganizationUnits, initialTeams]);

  async function refreshDirectory(): Promise<void> {
    if (!(actor.role === "SUPER_ADMIN" || actor.role === "ADMIN")) return;
    try {
      const [nextInvitations, nextUsers, nextMemberships] = await Promise.all([
        listCustomerInvitations(),
        listCustomerUsers(),
        listCustomerMemberships(),
      ]);
      setInvitations(nextInvitations);
      setUsers(nextUsers);
      setMemberships(nextMemberships);
      setDirectoryError(null);
    } catch (err) {
      setDirectoryError(err instanceof Error ? err.message : "Unable to load invitation directory.");
    }
  }

  useEffect(() => {
    void refreshDirectory();
  }, [actor.organizationId, actor.role]);

  const availableOus = useMemo(() => {
    if (actor.role !== "ADMIN") return loadedOus;
    if (actor.organizationUnitScopeIds.length === 0) return [];
    const allowed = new Set(actor.organizationUnitScopeIds);
    return loadedOus.filter((ou) => allowed.has(ou.id));
  }, [actor.role, actor.organizationUnitScopeIds, loadedOus]);

  const availableTeams = useMemo(() => {
    const ouScoped =
      actor.role === "ADMIN"
        ? loadedTeams.filter((team) =>
            actor.organizationUnitScopeIds.includes(team.organizationUnitId),
          )
        : loadedTeams;
    if (!selectedOuId) return ouScoped;
    return ouScoped.filter((team) => team.organizationUnitId === selectedOuId);
  }, [actor.role, actor.organizationUnitScopeIds, loadedTeams, selectedOuId]);

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!deliveryEnabled) {
      setErrorState({
        title: "Invitation submission gated",
        message:
          "Outbound email delivery is not connected in Member 02 AuthOutboxService yet. Invitations are disabled until delivery is active.",
      });
      return;
    }
    if (unconfirmedOutcomeLocked) {
      return;
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@") || trimmedEmail.length > 255) {
      setErrorState({
        title: "Invitation not created",
        message: "Enter a valid recipient email address (max 255 characters).",
      });
      return;
    }
    if (!allowedRoles.includes(targetRole)) {
      setErrorState({
        title: "Invitation not created",
        message: "Selected role is outside your invitation ceiling.",
      });
      return;
    }
    if (requiresScope && !selectedOuId && !selectedTeamId) {
      setErrorState({
        title: "Invitation not created",
        message:
          "ADMIN invitations require at least one authorized Organization Unit or Team scope.",
      });
      return;
    }
    if (boundOrgIdRef.current !== actor.organizationId) {
      setEmail("");
      setSelectedOuId("");
      setSelectedTeamId("");
      setLastCreated(null);
      setErrorState({
        title: "Invitation not created",
        message: "Organization session changed. Please review and try again.",
      });
      return;
    }

    const expectedOrgId = actor.organizationId;
    const seq = ++submitSeqRef.current;
    setSubmitting(true);
    setErrorState(null);
    setLastCreated(null);
    try {
      const created = await createCustomerInvitation({
        email: trimmedEmail,
        targetRole,
        organizationUnitScopeIds: selectedOuId ? [selectedOuId] : undefined,
        teamId: selectedTeamId || undefined,
      });
      if (seq !== submitSeqRef.current || boundOrgIdRef.current !== expectedOrgId) {
        return;
      }
      setLastCreated(created);
      setEmail("");
      setSelectedOuId("");
      setSelectedTeamId("");
      void refreshDirectory();
    } catch (err) {
      if (seq !== submitSeqRef.current || boundOrgIdRef.current !== expectedOrgId) {
        return;
      }
      const isUnconfirmedOutcome =
        !(err instanceof ApiRequestError) ||
        err.status === 0 ||
        err.status >= 502 ||
        err.code === "API_UNREACHABLE" ||
        err.code === "INVALID_RESPONSE";
      if (!isUnconfirmedOutcome) {
        setErrorState({
          title: "Invitation not created",
          message: err.message,
        });
      } else {
        setUnconfirmedOutcomeLocked(true);
        setErrorState({
          title: "Invitation status unconfirmed",
          message:
            "The server outcome could not be confirmed due to a network or gateway error. Check audit records before retrying to avoid duplicate invitations.",
        });
      }
    } finally {
      if (seq === submitSeqRef.current) {
        setSubmitting(false);
      }
    }
  }

  async function handleResend(invitationId: string): Promise<void> {
    if (!deliveryEnabled) return;
    setBusyInvitationId(invitationId);
    setErrorState(null);
    try {
      const resent = await resendCustomerInvitation(invitationId);
      setLastCreated(resent);
      await refreshDirectory();
    } catch (err) {
      setErrorState({
        title: "Invitation not resent",
        message: err instanceof Error ? err.message : "Unable to resend invitation.",
      });
    } finally {
      setBusyInvitationId(null);
    }
  }

  async function handleRevoke(invitationId: string): Promise<void> {
    setBusyInvitationId(invitationId);
    setErrorState(null);
    try {
      await revokeCustomerInvitation(invitationId);
      await refreshDirectory();
    } catch (err) {
      setErrorState({
        title: "Invitation not revoked",
        message: err instanceof Error ? err.message : "Unable to revoke invitation.",
      });
    } finally {
      setBusyInvitationId(null);
    }
  }

  const formDisabled = submitting || !deliveryEnabled || unconfirmedOutcomeLocked;
  const canManage = (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") && hasPermission(actor.permissionCodes, "ADMINISTER");

  return (
    <section
      className="surface"
      aria-labelledby="customer-invitations-heading"
      data-testid="customer-invitations-panel"
    >
      <div className="surface-toolbar">
        <div className="toolbar-title-group">
          <span className="section-icon-box">
            <Icon name="shield" />
          </span>
          <div>
            <h2 id="customer-invitations-heading">Customer User Invitations</h2>
            <p>
              Prepares 24-hour single-use customer invitations via Member 02&apos;s shared auth
              contract (<code>POST /api/v1/auth/customer/invitations</code>). No passwords or
              raw tokens are displayed in this UI.
            </p>
          </div>
        </div>
        <span className="status-pill tone-neutral" data-testid="invitations-status-pill">
          {deliveryEnabled ? "Ready · Outbox Active" : "Gated · Email Delivery Pending"}
        </span>
      </div>

      {!deliveryEnabled && (
        <div className="gated-notice-box" role="status" data-testid="invitations-outbox-notice">
          <Icon name="clock" />
          <div>
            <strong>Invitation submission gated pending Member 02 email delivery</strong>
            <p>
              <code>AuthOutboxService</code> currently uses an in-memory buffer with no SMTP or
              email provider transport, so invitations cannot be delivered to recipients yet.
              Submission is disabled until outbound delivery is connected.
            </p>
          </div>
        </div>
      )}

      {suspended && (
        <div
          className="gated-notice-box"
          role="status"
          data-testid="invitations-d033-notice"
        >
          <Icon name="lock" />
          <div>
            <strong>D-033 Suspended Tenant · Invitations Disabled</strong>
            <p>
              New customer invitations cannot be issued while your tenant lifecycle state is{" "}
              <code>SUSPENDED</code>.
            </p>
          </div>
        </div>
      )}

      {!suspended && !canInvite && (
        <div className="gated-notice-box" role="status">
          <Icon name="lock" />
          <div>
            <strong>Read-Only Access</strong>
            <p>
              Issuing customer invitations requires <code>ADMINISTER</code> permission with{" "}
              <code>SUPER_ADMIN</code> or <code>ADMIN</code> role (enforced server-side).
            </p>
          </div>
        </div>
      )}

      {errorState && (
        <div
          className="suspended-banner"
          role="alert"
          data-testid="invitation-error-banner"
        >
          <Icon name="warning" />
          <div>
            <strong>{errorState.title}</strong>
            <p>{errorState.message}</p>
            {unconfirmedOutcomeLocked && (
              <button
                type="button"
                className="btn-secondary"
                data-testid="invitation-acknowledge-unconfirmed"
                onClick={() => {
                  setUnconfirmedOutcomeLocked(false);
                  setErrorState(null);
                }}
              >
                Acknowledge &amp; Unlock Form
              </button>
            )}
          </div>
        </div>
      )}

      {lastCreated && (
        <div
          className="d033-scope-callout"
          role="status"
          data-testid="invitation-success-banner"
        >
          <strong>Invitation created:</strong>{" "}
          <code>{lastCreated.email}</code> registered as{" "}
          <code>{formatCustomerRoleLabel(lastCreated.targetRole as CustomerRole)}</code> (ID:{" "}
          <code>{lastCreated.invitationId}</code>, expires{" "}
          {formatExpiry(lastCreated.expiresAt)}).
        </div>
      )}

      {canInvite && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scope-preview-row"
          data-testid="customer-invitation-form"
        >
          <div>
            <label htmlFor="invite-email-input" className="detail-label">
              Recipient Email
            </label>
            <input
              id="invite-email-input"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (unconfirmedOutcomeLocked) {
                  setUnconfirmedOutcomeLocked(false);
                  setErrorState(null);
                }
              }}
              placeholder="colleague@organization.lk"
              maxLength={255}
              required
              disabled={formDisabled}
            />
          </div>
          <div>
            <label htmlFor="invite-role-select" className="detail-label">
              Target Role
            </label>
            <select
              id="invite-role-select"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as CustomerRole)}
              disabled={formDisabled}
            >
              {allowedRoles.map((role) => (
                <option key={role} value={role}>
                  {formatCustomerRoleLabel(role)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="invite-ou-select" className="detail-label">
              Organization Unit Scope{requiresScope ? " (OU or Team required)" : " (optional)"}
            </label>
            <select
              id="invite-ou-select"
              data-testid="invite-ou-select"
              value={selectedOuId}
              onChange={(e) => {
                setSelectedOuId(e.target.value);
                setSelectedTeamId("");
              }}
              disabled={formDisabled}
            >
              <option value="">
                {requiresScope ? "Select Organization Unit…" : "All Organization Units (Org-wide)"}
              </option>
              {availableOus.map((ou) => (
                <option key={ou.id} value={ou.id}>
                  {ou.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="invite-team-select" className="detail-label">
              Team Scope{requiresScope ? " (or OU above)" : " (optional)"}
            </label>
            <select
              id="invite-team-select"
              data-testid="invite-team-select"
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              disabled={formDisabled}
            >
              <option value="">No specific team</option>
              {availableTeams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button type="submit" className="btn-primary" disabled={formDisabled}>
              {!deliveryEnabled
                ? "Email Delivery Pending"
                : submitting
                  ? "Creating…"
                  : "Create Invitation"}
            </button>
          </div>
        </form>
      )}

      <div className="scope-preview-row" style={{ marginTop: 16 }}>
        <div>
          <span className="detail-label">Pending / Historical Invitations</span>
          {directoryError ? <p role="alert">{directoryError}</p> : null}
          {invitations.length === 0 ? (
            <p>No invitations found for this organization.</p>
          ) : (
            <div data-testid="customer-invitations-list">
              {invitations.map((inv) => {
                const isPending = inv.status === "PENDING";
                return (
                  <div key={inv.invitationId} className="scope-preview-row" data-testid="invitation-row">
                    <div>
                      <strong>{inv.email}</strong>{" "}
                      <code>{inv.intendedRole}</code>{" "}
                      <span className="status-pill tone-neutral">{inv.status}</span>
                    </div>
                    <div>
                      <small>Expires: {formatExpiry(inv.expiresAt)}</small>
                    </div>
                    <div>
                      {isPending && canManage && !suspended ? (
                        <>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={!deliveryEnabled || busyInvitationId === inv.invitationId}
                            onClick={() => void handleResend(inv.invitationId)}
                          >
                            Resend
                          </button>{" "}
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busyInvitationId === inv.invitationId}
                            onClick={() => void handleRevoke(inv.invitationId)}
                          >
                            Revoke
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="scope-preview-row" style={{ marginTop: 16 }}>
        <div>
          <span className="detail-label">User Directory</span>
          {users.length === 0 ? <p>No users found.</p> : (
            <div data-testid="customer-users-list">
              {users.map((u) => (
                <div key={u.userId} className="scope-preview-row" data-testid="customer-user-row">
                  <div><strong>{u.displayName}</strong> <code>{u.email}</code></div>
                  <div><small>Role: {u.role ?? "UNASSIGNED"} · Account: {u.accountStatus} · MFA: {u.mfaStatus}</small></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="scope-preview-row" style={{ marginTop: 16 }}>
        <div>
          <span className="detail-label">Memberships (Team / Organization Unit)</span>
          {memberships.length === 0 ? <p>No memberships found.</p> : (
            <div data-testid="customer-memberships-list">
              {memberships.map((m) => (
                <div key={m.userId} className="scope-preview-row" data-testid="customer-membership-row">
                  <div><strong>{m.userId}</strong> <code>{m.role ?? "UNASSIGNED"}</code></div>
                  <div><small>OUs: {m.organizationUnitIds.length > 0 ? m.organizationUnitIds.join(", ") : "none"}</small></div>
                  <div>
                    <small>
                      Teams: {m.teams.length > 0 ? m.teams.map((t) => `${t.teamName} (${t.relationship}${t.isPrimary ? ", primary" : ""})`).join("; ") : "none"}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
