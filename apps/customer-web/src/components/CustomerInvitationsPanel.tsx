import { useEffect, useMemo, useRef, useState, type FormEvent, type JSX } from "react";
import type { CustomerRole, InvitationCreatedResponseDto } from "@nuweraa/shared";
import {
  ApiRequestError,
  createCustomerInvitation,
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
}: {
  readonly actor: CustomerActorView;
}): JSX.Element {
  const suspended = isTenantSuspended(actor);
  const canInvite =
    hasPermission(actor.permissionCodes, "ADMINISTER") &&
    (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") &&
    !suspended;
  const allowedRoles = useMemo(
    () => allowedTargetRolesFor(actor.role),
    [actor.role],
  );

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [targetRole, setTargetRole] = useState<CustomerRole>(
    allowedRoles[0] ?? "MEMBER",
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<InvitationCreatedResponseDto | null>(null);

  const boundOrgIdRef = useRef<string>(actor.organizationId);
  const submitSeqRef = useRef(0);

  useEffect(() => {
    boundOrgIdRef.current = actor.organizationId;
    submitSeqRef.current += 1;
    setSubmitting(false);
    setEmail("");
    setFullName("");
    setTargetRole(allowedRoles[0] ?? "MEMBER");
    setErrorMessage(null);
    setLastCreated(null);
  }, [actor.organizationId, allowedRoles]);

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = fullName.trim();

    if (!trimmedEmail || !trimmedEmail.includes("@") || trimmedEmail.length > 255) {
      setErrorMessage("Enter a valid recipient email address (max 255 characters).");
      return;
    }
    if (!allowedRoles.includes(targetRole)) {
      setErrorMessage("Selected role is outside your invitation ceiling.");
      return;
    }
    if (boundOrgIdRef.current !== actor.organizationId) {
      setEmail("");
      setFullName("");
      setLastCreated(null);
      setErrorMessage("Organization session changed. Please review and try again.");
      return;
    }

    const expectedOrgId = actor.organizationId;
    const seq = ++submitSeqRef.current;
    setSubmitting(true);
    setErrorMessage(null);
    setLastCreated(null);
    try {
      const created = await createCustomerInvitation({
        email: trimmedEmail,
        fullName: trimmedName || undefined,
        targetRole,
      });
      if (seq !== submitSeqRef.current || boundOrgIdRef.current !== expectedOrgId) {
        return;
      }
      setLastCreated(created);
      setEmail("");
      setFullName("");
    } catch (err) {
      if (seq !== submitSeqRef.current || boundOrgIdRef.current !== expectedOrgId) {
        return;
      }
      setErrorMessage(
        err instanceof ApiRequestError
          ? err.message
          : "Invitation request could not be confirmed. Check audit records before retrying.",
      );
    } finally {
      if (seq === submitSeqRef.current) {
        setSubmitting(false);
      }
    }
  }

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
              Issues 24-hour single-use customer invitations via Member 02&apos;s shared auth
              contract (<code>POST /api/v1/auth/customer/invitations</code>). No passwords or
              raw tokens are displayed in this UI.
            </p>
          </div>
        </div>
        <span className="status-pill tone-ready">Live API · Member 02 Auth</span>
      </div>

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

      {errorMessage && (
        <div
          className="suspended-banner"
          role="alert"
          data-testid="invitation-error-banner"
        >
          <Icon name="warning" />
          <div>
            <strong>Invitation not created</strong>
            <p>{errorMessage}</p>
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
          <code>{lastCreated.email}</code> invited as{" "}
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
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@organization.lk"
              maxLength={255}
              required
              disabled={submitting}
            />
          </div>
          <div>
            <label htmlFor="invite-name-input" className="detail-label">
              Full Name (optional)
            </label>
            <input
              id="invite-name-input"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Kasun Perera"
              maxLength={160}
              disabled={submitting}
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
              disabled={submitting}
            >
              {allowedRoles.map((role) => (
                <option key={role} value={role}>
                  {formatCustomerRoleLabel(role)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? "Sending…" : "Send Invitation"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
