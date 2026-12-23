import { useCallback, useEffect, useState } from "react";
import type { FormEvent, JSX } from "react";
import {
  getDefaultPermissionsForPlatformRole,
  PLATFORM_ROLES,
  type AccountRecoveryStatusResponseDto,
  type InvitationCreatedResponseDto,
  type PlatformRecoveryCaseSummaryDto,
  type PlatformRole,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  approvePlatformRecovery,
  createPlatformInvitation,
  isSessionInvalidationErrorCode,
  listPlatformRecoveryCases,
  type ParsedApiError,
  type PlatformActorView,
} from "../api";
import { formatPlatformRoleLabel } from "../navigation";
import { Icon } from "./Icons";

export function PlatformOperatorsPanel({
  actor,
  onSessionInvalidated,
}: {
  readonly actor: PlatformActorView;
  readonly onSessionInvalidated: (error: ParsedApiError) => void;
}): JSX.Element {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [targetRole, setTargetRole] = useState<PlatformRole>("SUPPORT_AGENT");
  const [scopeType, setScopeType] = useState<"PLATFORM" | "TENANT">("PLATFORM");
  const [tenantScopeText, setTenantScopeText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ParsedApiError | null>(null);
  const [createdInvitation, setCreatedInvitation] =
    useState<InvitationCreatedResponseDto | null>(null);
  const [recoveryCases, setRecoveryCases] = useState<
    readonly PlatformRecoveryCaseSummaryDto[]
  >([]);
  const [isLoadingRecoveryCases, setIsLoadingRecoveryCases] = useState(false);
  const [recoveryError, setRecoveryError] = useState<ParsedApiError | null>(null);
  const [approvingCaseId, setApprovingCaseId] = useState<string | null>(null);
  const [approvedRecovery, setApprovedRecovery] =
    useState<AccountRecoveryStatusResponseDto | null>(null);

  const loadRecoveryCases = useCallback(async (): Promise<void> => {
    if (actor.role !== "PLATFORM_SUPER_ADMIN") return;
    setIsLoadingRecoveryCases(true);
    setRecoveryError(null);
    try {
      const response = await listPlatformRecoveryCases();
      setRecoveryCases(response.cases);
    } catch (err: unknown) {
      if (err instanceof ApiRequestError) {
        const parsed: ParsedApiError = {
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        };
        if (isSessionInvalidationErrorCode(err.code)) {
          onSessionInvalidated(parsed);
          return;
        }
        setRecoveryError(parsed);
      } else {
        setRecoveryError({
          status: 0,
          code: "UNEXPECTED_ERROR",
          message: "Unexpected error loading pending recovery requests.",
        });
      }
    } finally {
      setIsLoadingRecoveryCases(false);
    }
  }, [actor.role, onSessionInvalidated]);

  useEffect(() => {
    void loadRecoveryCases();
  }, [loadRecoveryCases]);

  async function handleApproveRecovery(recoveryCaseId: string): Promise<void> {
    setApprovingCaseId(recoveryCaseId);
    setRecoveryError(null);
    setApprovedRecovery(null);
    try {
      const result = await approvePlatformRecovery({ recoveryCaseId });
      setApprovedRecovery(result);
      await loadRecoveryCases();
    } catch (err: unknown) {
      if (err instanceof ApiRequestError) {
        const parsed: ParsedApiError = {
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        };
        if (isSessionInvalidationErrorCode(err.code)) {
          onSessionInvalidated(parsed);
          return;
        }
        setRecoveryError(parsed);
      } else {
        setRecoveryError({
          status: 0,
          code: "UNEXPECTED_ERROR",
          message: "Unexpected error approving platform recovery request.",
        });
      }
    } finally {
      setApprovingCaseId(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setCreatedInvitation(null);
    setIsSubmitting(true);

    const parsedTenantScopeIds =
      scopeType === "TENANT"
        ? tenantScopeText
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean)
        : undefined;

    try {
      const result = await createPlatformInvitation({
        email: email.trim(),
        ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
        targetRole,
        scopeType,
        ...(parsedTenantScopeIds ? { tenantScopeIds: parsedTenantScopeIds } : {}),
      });
      setCreatedInvitation(result);
      setEmail("");
      setFullName("");
      setTenantScopeText("");
    } catch (err: unknown) {
      if (err instanceof ApiRequestError) {
        const parsed: ParsedApiError = {
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        };
        if (isSessionInvalidationErrorCode(err.code)) {
          onSessionInvalidated(parsed);
          return;
        }
        setError(parsed);
      } else {
        setError({
          status: 0,
          code: "UNEXPECTED_ERROR",
          message: "Unexpected error creating platform operator invitation.",
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="operators-stack">
      <section
        className="surface operators-invite-surface"
        aria-labelledby="invite-operator-heading"
        data-testid="platform-invite-panel"
      >
        <div className="surface-toolbar">
          <div>
            <h2 id="invite-operator-heading">Invite Platform Operator</h2>
            <p>
              Calls Member 02&apos;s{" "}
              <code>POST /api/v1/auth/platform/invitations</code> (requires{" "}
              <code>PLATFORM_SUPER_ADMIN</code> + <code>ADMINISTER</code>).
            </p>
          </div>
          <span className="count-label">24H SINGLE-USE TOKEN</span>
        </div>

        <div className="platform-auth-body">
          {error && (
            <div
              className="api-error-banner"
              role="alert"
              data-testid="platform-invite-error"
            >
              <div className="api-error-header">
                <Icon name="error" />
                <strong>{error.code}</strong>
                {error.status > 0 && (
                  <span className="http-code-tag">HTTP {error.status}</span>
                )}
              </div>
              <p>{error.message}</p>
            </div>
          )}

          {createdInvitation && (
            <div
              className="invite-success-banner"
              role="status"
              data-testid="platform-invite-success"
            >
              <div className="invite-success-header">
                <Icon name="check" />
                <strong>Platform invitation issued</strong>
              </div>
              <p>
                Issued 24-hour single-use invitation for{" "}
                <strong>{createdInvitation.email}</strong> as{" "}
                <code>{createdInvitation.targetRole}</code>.
              </p>
              <p className="invite-meta">
                Invitation ID: <code>{createdInvitation.invitationId}</code> ·
                Expires:{" "}
                <code>
                  {new Date(createdInvitation.expiresAt).toLocaleString()}
                </code>{" "}
                (Raw token is dispatched out-of-band by AuthOutboxService and
                never exposed in HTTP responses.)
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} data-testid="platform-invite-form">
            <div className="invite-form-grid">
              <label className="form-field">
                Operator email
                <input
                  type="email"
                  name="email"
                  placeholder="agent@nuweraa.platform"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </label>

              <label className="form-field">
                Full name (optional)
                <input
                  type="text"
                  name="fullName"
                  placeholder="Support Agent"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  disabled={isSubmitting}
                />
              </label>

              <label className="form-field">
                Target platform role
                <select
                  name="targetRole"
                  value={targetRole}
                  onChange={(event) =>
                    setTargetRole(event.target.value as PlatformRole)
                  }
                  disabled={isSubmitting}
                >
                  {PLATFORM_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {formatPlatformRoleLabel(role)} ({role})
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                Authorization scope
                <select
                  name="scopeType"
                  value={scopeType}
                  onChange={(event) =>
                    setScopeType(event.target.value as "PLATFORM" | "TENANT")
                  }
                  disabled={isSubmitting}
                >
                  <option value="PLATFORM">PLATFORM (platform-wide)</option>
                  <option value="TENANT">TENANT (explicit tenant UUIDs)</option>
                </select>
              </label>
            </div>

            {scopeType === "TENANT" && (
              <label className="form-field">
                Scoped tenant UUID(s) (comma-separated)
                <input
                  type="text"
                  name="tenantScopeIds"
                  placeholder="00000000-0000-0000-0000-000000000000"
                  value={tenantScopeText}
                  onChange={(event) => setTenantScopeText(event.target.value)}
                  required
                  disabled={isSubmitting}
                />
                <small className="field-help">
                  Must reference existing Tenant UUIDs validated server-side.
                </small>
              </label>
            )}

            <div className="auth-form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting}
                data-testid="platform-invite-submit"
              >
                <Icon name="plus" />
                <span>
                  {isSubmitting ? "Issuing invitation…" : "Issue Operator Invitation"}
                </span>
              </button>
            </div>
          </form>
        </div>
      </section>

      <section
        className="surface"
        data-testid="platform-recovery-approvals"
      >
        <div className="surface-toolbar">
          <div>
            <h2>Pending Operator Recovery Requests (D-037)</h2>
            <p>
              Independent <code>PLATFORM_SUPER_ADMIN</code> approval issues a
              single-use 30-minute recovery token via out-of-band outbox
              delivery. Self-approval is blocked server-side.
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void loadRecoveryCases()}
            disabled={isLoadingRecoveryCases || approvingCaseId !== null}
            data-testid="platform-recovery-refresh"
          >
            {isLoadingRecoveryCases ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        <div className="panel-body-pad">
          {recoveryError && (
            <div className="api-error-banner" role="alert" data-testid="platform-recovery-approval-error">
              <div className="api-error-header">
                <Icon name="error" />
                <strong>{recoveryError.code}</strong>
                {recoveryError.status > 0 && (
                  <span className="http-code-tag">HTTP {recoveryError.status}</span>
                )}
              </div>
              <p>{recoveryError.message}</p>
            </div>
          )}

          {approvedRecovery && (
            <div className="inline-notice" role="status" data-testid="platform-recovery-approved-banner">
              <strong>Recovery approved ({approvedRecovery.status})</strong>
              <p>
                Case <code>{approvedRecovery.recoveryCaseId}</code> approved. A
                30-minute single-use <code>rec_</code> token has been dispatched
                via the out-of-band outbox (expires{" "}
                <code>{approvedRecovery.expiresAt}</code>).
              </p>
            </div>
          )}

          {recoveryCases.length === 0 ? (
            <p className="empty-state-note">
              No pending <code>PlatformOperator</code> recovery requests.
            </p>
          ) : (
            <div className="recovery-cases-list">
              {recoveryCases.map((item) => {
                const isSelf = item.targetPlatformOperatorId === actor.actorId;
                return (
                  <article
                    className="health-tile"
                    key={item.recoveryCaseId}
                    data-testid={`recovery-case-${item.recoveryCaseId}`}
                  >
                    <div className="health-tile-head">
                      <span>{item.caseStatus}</span>
                      <em className="dep-pill tone-degraded">{item.verificationStatus}</em>
                    </div>
                    <strong>{item.targetDisplayName || item.targetEmail}</strong>
                    <small>
                      Email: <code>{item.targetEmail}</code> · Opened{" "}
                      <code>{item.openedAt}</code>
                    </small>
                    <div className="auth-form-actions">
                      <button
                        type="button"
                        className="primary-button"
                        disabled={isSelf || approvingCaseId !== null}
                        onClick={() => void handleApproveRecovery(item.recoveryCaseId)}
                        data-testid={`approve-recovery-${item.recoveryCaseId}`}
                      >
                        <Icon name="shield" />
                        <span>
                          {isSelf
                            ? "Self-approval blocked (D-037)"
                            : approvingCaseId === item.recoveryCaseId
                              ? "Approving…"
                              : "Approve & Issue 30m Token"}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section
        className="surface role-matrix-surface"
        data-testid="platform-role-matrix"
      >
        <div className="surface-toolbar">
          <div>
            <h2>Platform Role &amp; Permission Boundaries (D-034)</h2>
            <p>
              Server-enforced separation across{" "}
              <code>PlatformOperator</code> roles (signed in as{" "}
              <code>{actor.role}</code>).
            </p>
          </div>
          <span className="count-label">DEFAULT DENY</span>
        </div>
        <div className="role-matrix-grid">
          {PLATFORM_ROLES.map((role) => {
            const perms = getDefaultPermissionsForPlatformRole(role);
            return (
              <article className="health-tile" key={role}>
                <div className="health-tile-head">
                  <span>{role}</span>
                  {actor.role === role && (
                    <em className="dep-pill tone-ready">Active</em>
                  )}
                </div>
                <strong>{formatPlatformRoleLabel(role)}</strong>
                <small>Permissions: {perms.join(", ")}</small>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
