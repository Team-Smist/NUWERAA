import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type {
  AccountRecoveryStatusResponseDto,
  MfaEnrollResponseDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  bootstrapCustomer,
  challengeCustomerMfa,
  enrollCustomerMfa,
  initiateCustomerRecovery,
  loginCustomer,
  redeemCustomerInvitation,
  redeemCustomerRecovery,
  verifyCustomerMfa,
  type ParsedApiError,
} from "../api";
import { Icon } from "./Icons";

export type CustomerAuthEntryMode =
  | "SIGN_IN"
  | "REDEEM_INVITATION"
  | "ACCOUNT_RECOVERY"
  | "BOOTSTRAP";

type AuthFlowStep =
  | { readonly step: "LOGIN" }
  | { readonly step: "BOOTSTRAP" }
  | { readonly step: "REDEEM_INVITATION" }
  | { readonly step: "ACCOUNT_RECOVERY" }
  | {
      readonly step: "MFA_ENROLL";
      readonly email: string;
      readonly challengeToken: string;
      readonly challengeExpiresAt: string;
      readonly enrollment: MfaEnrollResponseDto;
    }
  | {
      readonly step: "MFA_RECOVERY_CODES";
      readonly email: string;
      readonly recoveryCodes: readonly string[];
      readonly sessionExpiresAt: string;
    }
  | {
      readonly step: "MFA_CHALLENGE";
      readonly email: string;
      readonly challengeToken: string;
      readonly challengeExpiresAt: string;
    };

function entryStepForMode(mode: CustomerAuthEntryMode): AuthFlowStep {
  switch (mode) {
    case "REDEEM_INVITATION":
      return { step: "REDEEM_INVITATION" };
    case "ACCOUNT_RECOVERY":
      return { step: "ACCOUNT_RECOVERY" };
    case "BOOTSTRAP":
      return { step: "BOOTSTRAP" };
    default:
      return { step: "LOGIN" };
  }
}

function formatTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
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
    status: 0,
    code: "UNEXPECTED_ERROR",
    message: fallbackMessage,
  };
}

function formatApiErrorHint(code: string): string | null {
  switch (code) {
    case "IDENTITY_DOMAIN_MISMATCH":
      return "Platform operator accounts and sessions are strictly isolated from Customer Web. Use the Platform Control Console for operator sign-in.";
    case "TENANT_DEACTIVATED":
      return "Per D-042, deactivated tenants are terminal and customer sign-in is permanently disabled.";
    case "TENANT_SUSPENDED_READ_ONLY":
      return "This tenant is suspended (D-033 read-only KPI mode applies).";
    case "ACCOUNT_LOCKED":
      return "This account is locked. Contact your Customer Super Admin or Platform Support for audited recovery.";
    case "INVITATION_INVALID_OR_EXPIRED":
      return "Invitation tokens are single-use and expire after 24 hours. Request a fresh invitation from your administrator.";
    case "RECOVERY_APPROVAL_REQUIRED":
      return "Customer Super Admin recovery requires operator-assisted verification (D-037). Ask your Platform Support operator to issue a recovery token.";
    case "RECOVERY_EXPIRED_OR_USED":
      return "Recovery tokens are single-use and expire after 30 minutes (D-037).";
    case "BOOTSTRAP_ALREADY_COMPLETED":
      return "Initial Super Admin bootstrap has already been completed for this tenant.";
    case "BOOTSTRAP_TOKEN_INVALID":
      return "The bootstrap secret is invalid or expired. Use the operator-controlled deployment secret.";
    case "MFA_CODE_INVALID":
      return "The authenticator or recovery code was rejected. Check the time window and try again.";
    default:
      return null;
  }
}

export function CustomerAuthPanel({
  initialSessionNotice,
  onAuthenticated,
  mode = "SIGN_IN",
}: {
  readonly initialSessionNotice: ParsedApiError | null;
  readonly onAuthenticated: () => Promise<void>;
  readonly mode?: CustomerAuthEntryMode;
}): JSX.Element {
  const [flow, setFlow] = useState<AuthFlowStep>(entryStepForMode(mode));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [tenantCode, setTenantCode] = useState("");
  const [bootstrapSecret, setBootstrapSecret] = useState("");
  const [invitationToken, setInvitationToken] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryReason, setRecoveryReason] = useState("");
  const [recoveryToken, setRecoveryToken] = useState("");
  const [recoveryNewPassword, setRecoveryNewPassword] = useState("");
  const [recoveryStatus, setRecoveryStatus] =
    useState<AccountRecoveryStatusResponseDto | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<ParsedApiError | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const visibleError =
    error ??
    (initialSessionNotice && initialSessionNotice.code !== "AUTH_REQUIRED"
      ? initialSessionNotice
      : null);

  function resetToEntry(): void {
    setFlow(entryStepForMode(mode));
    setPassword("");
    setConfirmPassword("");
    setBootstrapSecret("");
    setInvitationToken("");
    setRecoveryToken("");
    setRecoveryNewPassword("");
    setTotpCode("");
    setRecoveryCode("");
    setUseRecoveryMode(false);
    setError(null);
    if (mode !== "ACCOUNT_RECOVERY") {
      setRecoveryStatus(null);
    }
  }

  async function continueAfterCredentialCheck(
    nextStep: "MFA_ENROLL" | "MFA_CHALLENGE",
    challengeToken: string,
    challengeExpiresAt: string,
    displayEmail: string,
  ): Promise<void> {
    if (nextStep === "MFA_ENROLL") {
      const enrollment = await enrollCustomerMfa({ challengeToken });
      setFlow({
        step: "MFA_ENROLL",
        email: displayEmail,
        challengeToken,
        challengeExpiresAt,
        enrollment,
      });
    } else {
      setFlow({
        step: "MFA_CHALLENGE",
        email: displayEmail,
        challengeToken,
        challengeExpiresAt,
      });
    }
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const loginResult = await loginCustomer({
        email: email.trim(),
        password,
      });
      setPassword("");
      await continueAfterCredentialCheck(
        loginResult.nextStep,
        loginResult.challengeToken,
        loginResult.challengeExpiresAt,
        email.trim(),
      );
    } catch (err: unknown) {
      setError(toParsedError(err, "Unexpected error during customer sign-in."));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleBootstrapSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError({
        status: 0,
        code: "PASSWORD_MISMATCH",
        message: "The password and confirmation do not match.",
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const result = await bootstrapCustomer({
        bootstrapSecret: bootstrapSecret.trim(),
        tenantCode: tenantCode.trim(),
        email: normalizedEmail,
        fullName: fullName.trim(),
        password,
      });
      setPassword("");
      setConfirmPassword("");
      setBootstrapSecret("");
      await continueAfterCredentialCheck(
        result.nextStep,
        result.challengeToken,
        result.challengeExpiresAt,
        normalizedEmail,
      );
    } catch (err: unknown) {
      setError(
        toParsedError(
          err,
          "Unexpected error during customer Super Admin bootstrap.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRedeemInvitationSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError({
        status: 0,
        code: "PASSWORD_MISMATCH",
        message: "The password and confirmation do not match.",
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const result = await redeemCustomerInvitation({
        invitationToken: invitationToken.trim(),
        ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
        password,
      });
      setInvitationToken("");
      setPassword("");
      setConfirmPassword("");
      await continueAfterCredentialCheck(
        result.nextStep,
        result.challengeToken,
        result.challengeExpiresAt,
        normalizedEmail || "your invited account",
      );
    } catch (err: unknown) {
      setError(
        toParsedError(err, "Unexpected error while redeeming invitation."),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleInitiateRecovery(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await initiateCustomerRecovery({
        email: recoveryEmail.trim().toLowerCase(),
        reason: recoveryReason.trim(),
      });
      setRecoveryStatus(result);
    } catch (err: unknown) {
      setError(
        toParsedError(err, "Unexpected error while requesting recovery."),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRedeemRecovery(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await redeemCustomerRecovery({
        recoveryToken: recoveryToken.trim(),
        ...(recoveryNewPassword ? { newPassword: recoveryNewPassword } : {}),
      });
      const displayEmail = recoveryEmail.trim().toLowerCase() || "your account";
      setRecoveryToken("");
      setRecoveryNewPassword("");
      await continueAfterCredentialCheck(
        result.nextStep,
        result.challengeToken,
        result.challengeExpiresAt,
        displayEmail,
      );
    } catch (err: unknown) {
      setError(
        toParsedError(err, "Unexpected error while redeeming recovery token."),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyEnrollment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (flow.step !== "MFA_ENROLL") return;
    setError(null);
    setIsSubmitting(true);
    try {
      const verified = await verifyCustomerMfa({
        challengeToken: flow.challengeToken,
        enrollmentId: flow.enrollment.enrollmentId,
        totpCode: totpCode.trim(),
      });
      setTotpCode("");
      setFlow({
        step: "MFA_RECOVERY_CODES",
        email: flow.email,
        recoveryCodes: verified.recoveryCodes,
        sessionExpiresAt: verified.sessionExpiresAt,
      });
    } catch (err: unknown) {
      setError(toParsedError(err, "Unable to verify the authenticator code."));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleMfaChallenge(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (flow.step !== "MFA_CHALLENGE") return;
    setError(null);
    setIsSubmitting(true);
    try {
      await challengeCustomerMfa(
        useRecoveryMode
          ? {
              challengeToken: flow.challengeToken,
              recoveryCode: recoveryCode.trim(),
            }
          : {
              challengeToken: flow.challengeToken,
              totpCode: totpCode.trim(),
            },
      );
      setTotpCode("");
      setRecoveryCode("");
      await onAuthenticated();
    } catch (err: unknown) {
      setError(toParsedError(err, "Unable to complete MFA verification."));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyManualKey(manualKey: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(manualKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      setCopiedKey(false);
    }
  }

  const errorHint = visibleError ? formatApiErrorHint(visibleError.code) : null;

  return (
    <section
      className="surface auth-card"
      aria-labelledby="customer-auth-heading"
      data-testid="customer-auth-panel"
      data-auth-mode={mode}
    >
      <div className="auth-card-header">
        <span className="section-icon-box">
          <Icon name="lock" />
        </span>
        <div>
          <p className="eyebrow">CUSTOMER IDENTITY DOMAIN</p>
          <h2 id="customer-auth-heading">
            {flow.step === "LOGIN" && "Sign in to NUWERAA Customer Web"}
            {flow.step === "BOOTSTRAP" &&
              "One-Time Customer Super Admin Bootstrap"}
            {flow.step === "REDEEM_INVITATION" && "Redeem Customer Invitation"}
            {flow.step === "ACCOUNT_RECOVERY" && "Customer Account Recovery"}
            {flow.step === "MFA_ENROLL" && "Enroll Mandatory TOTP MFA"}
            {flow.step === "MFA_RECOVERY_CODES" && "Save Your One-Time Recovery Codes"}
            {flow.step === "MFA_CHALLENGE" && "Two-Factor Verification"}
          </h2>
        </div>
      </div>

      {visibleError && (
        <div className="api-error-banner" role="alert" data-testid="auth-error-banner">
          <div className="api-error-header">
            <Icon name="error" />
            <strong>{visibleError.code}</strong>
            {visibleError.status > 0 && (
              <span className="http-code-tag">HTTP {visibleError.status}</span>
            )}
          </div>
          <p>{visibleError.message}</p>
          {errorHint && <p className="api-error-hint">{errorHint}</p>}
          {visibleError.traceId && (
            <p className="api-error-trace">
              Trace ID: <code>{visibleError.traceId}</code>
            </p>
          )}
        </div>
      )}

      {flow.step === "LOGIN" && (
        <form className="auth-form" onSubmit={handleLoginSubmit} data-testid="customer-login-form">
          <p className="auth-intro">
            Authenticate with your customer organization credentials. Navigation and
            workspace capabilities are derived strictly from the server-resolved session.
          </p>
          <label className="form-field">
            <span>Work email</span>
            <input
              type="email"
              name="email"
              autoComplete="username"
              placeholder="you@organization.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <div className="auth-form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting}
              data-testid="login-submit-button"
            >
              <Icon name="login" />
              <span>{isSubmitting ? "Verifying…" : "Continue to MFA"}</span>
            </button>
          </div>
        </form>
      )}

      {flow.step === "BOOTSTRAP" && (
        <form
          className="auth-form"
          onSubmit={handleBootstrapSubmit}
          data-testid="customer-bootstrap-form"
        >
          <p className="auth-intro">
            Non-public, operator-controlled one-time bootstrap for the first Customer
            Super Admin. The server requires the deployment bootstrap secret and rejects
            replay after completion. This is not a public sign-up form.
          </p>
          <label className="form-field">
            <span>Bootstrap secret</span>
            <input
              type="password"
              name="bootstrapSecret"
              autoComplete="off"
              value={bootstrapSecret}
              onChange={(event) => setBootstrapSecret(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Tenant code</span>
            <input
              type="text"
              name="tenantCode"
              autoComplete="organization"
              value={tenantCode}
              onChange={(event) => setTenantCode(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Super Admin full name</span>
            <input
              type="text"
              name="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Work email</span>
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <p className="auth-field-hint">
            Use at least 12 characters with uppercase, lowercase, a digit, and a symbol.
          </p>
          <label className="form-field">
            <span>Confirm password</span>
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <div className="auth-form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting}
              data-testid="bootstrap-submit-button"
            >
              <Icon name="shield" />
              <span>{isSubmitting ? "Bootstrapping…" : "Bootstrap & Continue to MFA"}</span>
            </button>
          </div>
        </form>
      )}

      {flow.step === "REDEEM_INVITATION" && (
        <form
          className="auth-form"
          onSubmit={handleRedeemInvitationSubmit}
          data-testid="customer-invitation-redeem-form"
        >
          <p className="auth-intro">
            Paste the single-use invitation token delivered to you out-of-band by your
            administrator. The server resolves and enforces your organization, role and
            scope. Tokens expire after 24 hours and are never accepted from the URL.
          </p>
          <label className="form-field">
            <span>Invitation token</span>
            <input
              type="text"
              name="invitationToken"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste single-use invitation token"
              value={invitationToken}
              onChange={(event) => setInvitationToken(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Full name (optional)</span>
            <input
              type="text"
              name="fullName"
              autoComplete="name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Work email</span>
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@organization.com"
              disabled={isSubmitting}
            />
          </label>
          <label className="form-field">
            <span>Create password</span>
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <p className="auth-field-hint">
            Use at least 12 characters with uppercase, lowercase, a digit, and a symbol.
          </p>
          <label className="form-field">
            <span>Confirm password</span>
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <div className="auth-form-actions">
            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting}
              data-testid="invitation-redeem-submit-button"
            >
              <Icon name="check" />
              <span>{isSubmitting ? "Redeeming…" : "Redeem Invitation & Continue to MFA"}</span>
            </button>
          </div>
        </form>
      )}

      {flow.step === "ACCOUNT_RECOVERY" && (
        <div className="auth-form" data-testid="customer-recovery-panel">
          <p className="auth-intro">
            Request an audited account recovery and redeem the single-use token issued
            after approval. Single-use recovery tokens expire after 30 minutes (D-037).
            Recovery never disables mandatory TOTP MFA — you will re-enroll before access
            is granted.
          </p>

          <form
            className="auth-form"
            onSubmit={handleInitiateRecovery}
            data-testid="customer-recovery-initiate-form"
          >
            <h3 className="auth-subheading">1. Request recovery</h3>
            <label className="form-field">
              <span>Account email</span>
              <input
                type="email"
                name="recoveryEmail"
                autoComplete="username"
                value={recoveryEmail}
                onChange={(event) => setRecoveryEmail(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              <span>Recovery reason</span>
              <input
                type="text"
                name="recoveryReason"
                value={recoveryReason}
                onChange={(event) => setRecoveryReason(event.target.value)}
                placeholder="Lost authenticator device"
                minLength={3}
                required
                disabled={isSubmitting}
              />
            </label>
            <div className="auth-form-actions">
              <button
                type="submit"
                className="secondary-button"
                disabled={isSubmitting}
                data-testid="recovery-initiate-submit-button"
              >
                <Icon name="clock" />
                <span>{isSubmitting ? "Submitting…" : "Request Account Recovery"}</span>
              </button>
            </div>
          </form>

          {recoveryStatus && (
            <div
              className="recovery-status-box"
              role="status"
              data-testid="recovery-status-box"
            >
              <strong>Recovery request status: {recoveryStatus.status}</strong>
              <p>
                Case <code>{recoveryStatus.recoveryCaseId}</code> expires{" "}
                {formatTimestamp(recoveryStatus.expiresAt)}.
              </p>
              <p>
                {recoveryStatus.requiresOperatorOrSuperAdminApproval
                  ? "An administrator or Platform Support operator must approve this request and deliver a single-use recovery token out-of-band (30-minute TTL)."
                  : "The single-use recovery token has been issued out-of-band. Paste it below to continue (30-minute TTL)."}
              </p>
            </div>
          )}

          <form
            className="auth-form"
            onSubmit={handleRedeemRecovery}
            data-testid="customer-recovery-redeem-form"
          >
            <h3 className="auth-subheading">2. Redeem recovery token</h3>
            <label className="form-field">
              <span>Recovery token</span>
              <input
                type="text"
                name="recoveryToken"
                autoComplete="off"
                spellCheck={false}
                placeholder="Paste single-use recovery token"
                value={recoveryToken}
                onChange={(event) => setRecoveryToken(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              <span>New password (optional)</span>
              <input
                type="password"
                name="recoveryNewPassword"
                autoComplete="new-password"
                value={recoveryNewPassword}
                onChange={(event) => setRecoveryNewPassword(event.target.value)}
                disabled={isSubmitting}
              />
            </label>
            <p className="auth-field-hint">
              If set, the password must satisfy the same 12+ character policy. Mandatory
              TOTP MFA re-enrollment always follows recovery.
            </p>
            <div className="auth-form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting}
                data-testid="recovery-redeem-submit-button"
              >
                <Icon name="shield" />
                <span>{isSubmitting ? "Redeeming…" : "Redeem Token & Continue to MFA"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {flow.step === "MFA_ENROLL" && (
        <form className="auth-form" onSubmit={handleVerifyEnrollment} data-testid="mfa-enroll-form">
          <p className="auth-intro">
            Mandatory TOTP enrollment is required for <strong>{flow.email}</strong> before an
            active customer session is issued.
          </p>
          <div className="mfa-secret-box">
            <div className="mfa-secret-row">
              <span className="mfa-secret-label">Manual entry key</span>
              <button
                type="button"
                className="text-button"
                onClick={() => void handleCopyManualKey(flow.enrollment.manualEntryKey)}
              >
                {copiedKey ? "Copied" : "Copy key"}
              </button>
            </div>
            <code className="mfa-manual-key">{flow.enrollment.manualEntryKey}</code>
            <details className="otpauth-details">
              <summary>Show otpauth:// provisioning URI</summary>
              <code className="otpauth-uri">{flow.enrollment.otpauthUri}</code>
            </details>
          </div>

          <label className="form-field">
            <span>6-digit authenticator code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              value={totpCode}
              onChange={(event) => setTotpCode(event.target.value)}
              required
              disabled={isSubmitting}
            />
          </label>
          <div className="auth-form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={resetToEntry}
              disabled={isSubmitting}
            >
              Back
            </button>
            <button type="submit" className="primary-button" disabled={isSubmitting}>
              <Icon name="shield" />
              <span>{isSubmitting ? "Verifying…" : "Verify & Activate MFA"}</span>
            </button>
          </div>
        </form>
      )}

      {flow.step === "MFA_RECOVERY_CODES" && (
        <div className="auth-form" data-testid="mfa-recovery-codes-panel">
          <p className="auth-intro">
            MFA is verified for <strong>{flow.email}</strong>. Store these single-use recovery
            codes securely — they are shown only once and hashed on the server.
          </p>
          <div className="recovery-codes-grid">
            {flow.recoveryCodes.map((code) => (
              <code key={code} className="recovery-code-chip">
                {code}
              </code>
            ))}
          </div>
          <div className="auth-form-actions">
            <button
              type="button"
              className="primary-button"
              onClick={() => void onAuthenticated()}
              data-testid="confirm-recovery-codes-button"
            >
              <Icon name="check" />
              <span>Continue to Customer Workspace</span>
            </button>
          </div>
        </div>
      )}

      {flow.step === "MFA_CHALLENGE" && (
        <form className="auth-form" onSubmit={handleMfaChallenge} data-testid="mfa-challenge-form">
          <p className="auth-intro">
            Enter your 6-digit TOTP authenticator code for <strong>{flow.email}</strong>{" "}
            {useRecoveryMode ? "or switch back to TOTP." : "to establish your session."}
          </p>

          {!useRecoveryMode ? (
            <label className="form-field">
              <span>6-digit TOTP code</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
          ) : (
            <label className="form-field">
              <span>Single-use recovery code</span>
              <input
                type="text"
                autoComplete="off"
                placeholder="XXXX-XXXX"
                value={recoveryCode}
                onChange={(event) => setRecoveryCode(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
          )}

          <div className="auth-mode-switch">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setUseRecoveryMode((prev) => !prev);
                setError(null);
              }}
            >
              {useRecoveryMode
                ? "Use 6-digit authenticator code instead"
                : "Use a single-use recovery code instead"}
            </button>
          </div>

          <div className="auth-form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={resetToEntry}
              disabled={isSubmitting}
            >
              Back
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={isSubmitting}
              data-testid="mfa-challenge-submit-button"
            >
              <Icon name="shield" />
              <span>{isSubmitting ? "Completing sign-in…" : "Verify & Sign In"}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
