import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type {
  AccountRecoveryStatusResponseDto,
  MfaEnrollResponseDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  challengePlatformMfa,
  enrollPlatformMfa,
  initiatePlatformRecovery,
  loginPlatform,
  redeemPlatformInvitation,
  redeemPlatformRecovery,
  verifyPlatformMfa,
  type ParsedApiError,
} from "../api";
import { Icon } from "./Icons";

export type PlatformAuthEntryMode =
  | "SIGN_IN"
  | "INVITE_REDEEM"
  | "RECOVERY_INITIATE"
  | "RECOVERY_REDEEM";

type AuthFlowStep =
  | { readonly step: "ENTRY"; readonly mode: PlatformAuthEntryMode }
  | {
      readonly step: "MFA_ENROLL";
      readonly label: string;
      readonly challengeToken: string;
      readonly challengeExpiresAt: string;
      readonly enrollment: MfaEnrollResponseDto;
    }
  | {
      readonly step: "MFA_RECOVERY_CODES";
      readonly label: string;
      readonly recoveryCodes: readonly string[];
      readonly sessionExpiresAt: string;
    }
  | {
      readonly step: "MFA_CHALLENGE";
      readonly label: string;
      readonly challengeToken: string;
      readonly challengeExpiresAt: string;
    };

function formatPlatformErrorHint(code: string): string | null {
  switch (code) {
    case "IDENTITY_DOMAIN_MISMATCH":
      return "Customer accounts (User) cannot sign in to Control Console. PlatformOperator credentials are strictly isolated (D-02 / D-08).";
    case "ACCOUNT_LOCKED":
      return "This PlatformOperator account is locked. Contact a Platform Super Admin for audited recovery.";
    case "ACCOUNT_DEACTIVATED":
      return "This PlatformOperator account has been deactivated.";
    case "SESSION_EXPIRED":
    case "SESSION_REVOKED":
      return "Your Control Console session ended or was revoked server-side. Authenticate again with password and TOTP MFA.";
    case "INVITATION_INVALID_OR_EXPIRED":
      return "Platform operator invitations are single-use and expire after 24 hours. Request a fresh invitation from a Platform Super Admin.";
    case "RECOVERY_EXPIRED_OR_USED":
      return "Per D-037, operator recovery tokens are single-use and expire after 30 minutes.";
    default:
      return null;
  }
}

export function PlatformAuthPanel({
  initialSessionNotice,
  onAuthenticated,
  mode = "SIGN_IN",
}: {
  readonly initialSessionNotice: ParsedApiError | null;
  readonly onAuthenticated: () => Promise<void>;
  readonly mode?: PlatformAuthEntryMode;
}): JSX.Element {
  const [flow, setFlow] = useState<AuthFlowStep>({
    step: "ENTRY",
    mode,
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invitationToken, setInvitationToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [recoveryToken, setRecoveryToken] = useState("");
  const [recoveryReason, setRecoveryReason] = useState("");
  const [recoveryRequestResult, setRecoveryRequestResult] =
    useState<AccountRecoveryStatusResponseDto | null>(null);
  const [newPassword, setNewPassword] = useState("");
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

  const isSessionEndedNotice =
    visibleError?.code === "SESSION_EXPIRED" ||
    visibleError?.code === "SESSION_REVOKED";

  function switchEntryMode(mode: PlatformAuthEntryMode): void {
    setFlow({ step: "ENTRY", mode });
    setPassword("");
    setNewPassword("");
    setTotpCode("");
    setRecoveryCode("");
    setUseRecoveryMode(false);
    setError(null);
  }

  function resetToLogin(): void {
    switchEntryMode("SIGN_IN");
  }

  function captureError(err: unknown, fallbackMessage: string): void {
    if (err instanceof ApiRequestError) {
      setError({
        status: err.status,
        code: err.code,
        message: err.message,
        traceId: err.traceId,
      });
    } else {
      setError({
        status: 0,
        code: "UNEXPECTED_ERROR",
        message: fallbackMessage,
      });
    }
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const normalizedEmail = email.trim();
      const loginResult = await loginPlatform({
        email: normalizedEmail,
        password,
      });
      setPassword("");

      if (loginResult.nextStep === "MFA_ENROLL") {
        const enrollment = await enrollPlatformMfa({
          challengeToken: loginResult.challengeToken,
        });
        setFlow({
          step: "MFA_ENROLL",
          label: normalizedEmail,
          challengeToken: loginResult.challengeToken,
          challengeExpiresAt: loginResult.challengeExpiresAt,
          enrollment,
        });
      } else {
        setFlow({
          step: "MFA_CHALLENGE",
          label: normalizedEmail,
          challengeToken: loginResult.challengeToken,
          challengeExpiresAt: loginResult.challengeExpiresAt,
        });
      }
    } catch (err: unknown) {
      captureError(err, "Unexpected error during platform sign-in.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleInviteRedeemSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const redeemed = await redeemPlatformInvitation({
        invitationToken: invitationToken.trim(),
        ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
        password,
      });
      setInvitationToken("");
      setPassword("");

      const enrollment = await enrollPlatformMfa({
        challengeToken: redeemed.challengeToken,
      });
      setFlow({
        step: "MFA_ENROLL",
        label: fullName.trim() || "Invited operator",
        challengeToken: redeemed.challengeToken,
        challengeExpiresAt: redeemed.challengeExpiresAt,
        enrollment,
      });
    } catch (err: unknown) {
      captureError(err, "Unexpected error while redeeming platform invitation.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRecoveryInitiateSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setRecoveryRequestResult(null);
    setIsSubmitting(true);
    try {
      const result = await initiatePlatformRecovery({
        email: email.trim(),
        reason: recoveryReason.trim(),
      });
      setRecoveryRequestResult(result);
      setRecoveryReason("");
    } catch (err: unknown) {
      captureError(err, "Unexpected error while submitting recovery request.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRecoveryRedeemSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const redeemed = await redeemPlatformRecovery({
        recoveryToken: recoveryToken.trim(),
        ...(newPassword ? { newPassword } : {}),
      });
      setRecoveryToken("");
      setNewPassword("");

      if (redeemed.nextStep === "MFA_ENROLL") {
        const enrollment = await enrollPlatformMfa({
          challengeToken: redeemed.challengeToken,
        });
        setFlow({
          step: "MFA_ENROLL",
          label: "Recovered operator",
          challengeToken: redeemed.challengeToken,
          challengeExpiresAt: redeemed.challengeExpiresAt,
          enrollment,
        });
      } else {
        setFlow({
          step: "MFA_CHALLENGE",
          label: "Recovered operator",
          challengeToken: redeemed.challengeToken,
          challengeExpiresAt: redeemed.challengeExpiresAt,
        });
      }
    } catch (err: unknown) {
      captureError(err, "Unexpected error while redeeming platform recovery token.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyEnrollment(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (flow.step !== "MFA_ENROLL") return;
    setError(null);
    setIsSubmitting(true);
    try {
      const verified = await verifyPlatformMfa({
        challengeToken: flow.challengeToken,
        enrollmentId: flow.enrollment.enrollmentId,
        totpCode: totpCode.trim(),
      });
      setTotpCode("");
      setFlow({
        step: "MFA_RECOVERY_CODES",
        label: flow.label,
        recoveryCodes: verified.recoveryCodes,
        sessionExpiresAt: verified.sessionExpiresAt,
      });
    } catch (err: unknown) {
      captureError(err, "Unexpected error during MFA enrollment verification.");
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
      await challengePlatformMfa(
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
      captureError(err, "Unexpected error during MFA challenge verification.");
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

  const errorHint = visibleError ? formatPlatformErrorHint(visibleError.code) : null;

  return (
    <section
      className="surface platform-auth-surface"
      aria-labelledby="platform-auth-heading"
      data-testid="platform-auth-panel"
    >
      <div className="surface-toolbar">
        <div>
          <h2 id="platform-auth-heading">
            {flow.step === "ENTRY" && flow.mode === "SIGN_IN" && "Platform Operator Sign-In"}
            {flow.step === "ENTRY" && flow.mode === "INVITE_REDEEM" && "Activate Platform Operator Invitation"}
            {flow.step === "ENTRY" && flow.mode === "RECOVERY_INITIATE" && "Request Operator Account Recovery"}
            {flow.step === "ENTRY" && flow.mode === "RECOVERY_REDEEM" && "Complete Operator Account Recovery"}
            {flow.step === "MFA_ENROLL" && "Enroll Platform TOTP MFA"}
            {flow.step === "MFA_RECOVERY_CODES" && "Save One-Time Recovery Codes"}
            {flow.step === "MFA_CHALLENGE" && "Operator Two-Factor Verification"}
          </h2>
          <p>
            Consumes Member 02&apos;s shared <code>/api/v1/auth/platform/*</code>{" "}
            identity contract (<code>PlatformOperator</code> domain only · no
            public signup).
          </p>
        </div>
        <span className="count-label">MFA REQUIRED</span>
      </div>

      {flow.step === "ENTRY" && (
        <div className="auth-mode-tabs" role="tablist" aria-label="Platform operator authentication modes">
          <button
            type="button"
            role="tab"
            aria-selected={flow.mode === "SIGN_IN"}
            className={`auth-mode-tab ${flow.mode === "SIGN_IN" ? "auth-mode-tab-active" : ""}`}
            onClick={() => switchEntryMode("SIGN_IN")}
            data-testid="auth-tab-signin"
          >
            Operator Sign-In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={flow.mode === "INVITE_REDEEM"}
            className={`auth-mode-tab ${flow.mode === "INVITE_REDEEM" ? "auth-mode-tab-active" : ""}`}
            onClick={() => switchEntryMode("INVITE_REDEEM")}
            data-testid="auth-tab-invite-redeem"
          >
            Activate Invitation
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={flow.mode === "RECOVERY_INITIATE"}
            className={`auth-mode-tab ${flow.mode === "RECOVERY_INITIATE" ? "auth-mode-tab-active" : ""}`}
            onClick={() => switchEntryMode("RECOVERY_INITIATE")}
            data-testid="auth-tab-recovery-initiate"
          >
            Request Recovery
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={flow.mode === "RECOVERY_REDEEM"}
            className={`auth-mode-tab ${flow.mode === "RECOVERY_REDEEM" ? "auth-mode-tab-active" : ""}`}
            onClick={() => switchEntryMode("RECOVERY_REDEEM")}
            data-testid="auth-tab-recovery-redeem"
          >
            Redeem Recovery (D-037)
          </button>
        </div>
      )}

      <div className="platform-auth-body">
        {isSessionEndedNotice && (
          <div
            className="session-expired-banner"
            role="status"
            data-testid="platform-session-expired-banner"
          >
            <Icon name="clock" />
            <div>
              <strong>Session ended ({visibleError.code})</strong>
              <p>{visibleError.message}</p>
              {errorHint && <p className="api-error-hint">{errorHint}</p>}
            </div>
          </div>
        )}

        {visibleError && !isSessionEndedNotice && (
          <div
            className="api-error-banner"
            role="alert"
            data-testid="platform-auth-error"
          >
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

        {flow.step === "ENTRY" && flow.mode === "SIGN_IN" && (
          <form onSubmit={handleLoginSubmit} data-testid="platform-login-form">
            <label className="form-field">
              Operator email
              <input
                type="email"
                name="email"
                autoComplete="username"
                placeholder="operator@nuweraa.platform"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              Password
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                placeholder="Enter operator password"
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
                data-testid="platform-login-submit"
              >
                <Icon name="login" />
                <span>{isSubmitting ? "Verifying…" : "Continue to Operator MFA"}</span>
              </button>
            </div>
          </form>
        )}

        {flow.step === "ENTRY" && flow.mode === "INVITE_REDEEM" && (
          <form
            onSubmit={handleInviteRedeemSubmit}
            data-testid="platform-invite-redeem-form"
          >
            <p className="auth-intro">
              Redeem a 24-hour single-use <code>PlatformOperator</code> invitation
              token issued by a Platform Super Admin. Password setup and TOTP MFA
              enrollment are mandatory before session activation.
            </p>
            <label className="form-field">
              Invitation token
              <input
                type="text"
                name="invitationToken"
                autoComplete="off"
                placeholder="pinv_..."
                value={invitationToken}
                onChange={(event) => setInvitationToken(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              Display name (optional)
              <input
                type="text"
                name="fullName"
                autoComplete="name"
                placeholder="Support / Operations Operator"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              Set strong password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                placeholder="Minimum 12 chars (upper, lower, digit, symbol)"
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
                data-testid="platform-invite-redeem-submit"
              >
                <Icon name="shield" />
                <span>
                  {isSubmitting ? "Activating…" : "Redeem & Enroll TOTP MFA"}
                </span>
              </button>
            </div>
          </form>
        )}

        {flow.step === "ENTRY" && flow.mode === "RECOVERY_INITIATE" && (
          <form
            onSubmit={handleRecoveryInitiateSubmit}
            data-testid="platform-recovery-initiate-form"
          >
            <p className="auth-intro">
              Request audited <code>D-037</code> operator recovery. Requests
              require independent approval by another{" "}
              <code>PLATFORM_SUPER_ADMIN</code> (self-approval is strictly
              prohibited).
            </p>
            {recoveryRequestResult && (
              <div
                className="inline-notice"
                role="status"
                data-testid="platform-recovery-initiate-success"
              >
                <strong>Recovery request recorded ({recoveryRequestResult.status})</strong>
                <p>
                  Case ID: <code>{recoveryRequestResult.recoveryCaseId}</code>.
                  Once an independent Platform Super Admin approves this request,
                  redeem your 30-minute outbox token in{" "}
                  <strong>Redeem Recovery (D-037)</strong>.
                </p>
              </div>
            )}
            <label className="form-field">
              Operator email
              <input
                type="email"
                name="email"
                autoComplete="username"
                placeholder="operator@nuweraa.platform"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              Recovery reason
              <input
                type="text"
                name="reason"
                placeholder="Lost authenticator or forgotten password"
                value={recoveryReason}
                onChange={(event) => setRecoveryReason(event.target.value)}
                minLength={3}
                required
                disabled={isSubmitting}
              />
            </label>
            <div className="auth-form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting}
                data-testid="platform-recovery-initiate-submit"
              >
                <Icon name="shield" />
                <span>
                  {isSubmitting ? "Submitting…" : "Submit Recovery Request"}
                </span>
              </button>
            </div>
          </form>
        )}

        {flow.step === "ENTRY" && flow.mode === "RECOVERY_REDEEM" && (
          <form
            onSubmit={handleRecoveryRedeemSubmit}
            data-testid="platform-recovery-redeem-form"
          >
            <p className="auth-intro">
              Redeem an approved 30-minute single-use operator recovery token
              (<code>D-037</code>). Recovery always enforces fresh TOTP MFA
              enrollment and is audited.
            </p>
            <label className="form-field">
              Recovery token
              <input
                type="text"
                name="recoveryToken"
                autoComplete="off"
                placeholder="rec_..."
                value={recoveryToken}
                onChange={(event) => setRecoveryToken(event.target.value)}
                required
                disabled={isSubmitting}
              />
            </label>
            <label className="form-field">
              New password (optional)
              <input
                type="password"
                name="newPassword"
                autoComplete="new-password"
                placeholder="Leave blank to keep existing password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                disabled={isSubmitting}
              />
            </label>
            <div className="auth-form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting}
                data-testid="platform-recovery-redeem-submit"
              >
                <Icon name="shield" />
                <span>
                  {isSubmitting ? "Verifying…" : "Redeem Recovery & Enroll MFA"}
                </span>
              </button>
            </div>
          </form>
        )}

        {flow.step === "MFA_ENROLL" && (
          <form
            onSubmit={handleVerifyEnrollment}
            data-testid="platform-mfa-enroll-form"
          >
            <p className="auth-intro">
              Mandatory TOTP MFA enrollment is required for{" "}
              <strong>{flow.label}</strong> before a Control Console session is
              issued.
            </p>
            <div className="mfa-secret-box">
              <div className="mfa-secret-row">
                <span>Manual entry key</span>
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
              6-digit authenticator code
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
                onClick={resetToLogin}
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
          <div data-testid="platform-recovery-codes">
            <p className="auth-intro">
              MFA is verified for <strong>{flow.label}</strong>. Store these
              single-use recovery codes securely — they cannot be displayed again.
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
                data-testid="platform-continue-button"
              >
                <Icon name="check" />
                <span>Continue to Control Console</span>
              </button>
            </div>
          </div>
        )}

        {flow.step === "MFA_CHALLENGE" && (
          <form
            onSubmit={handleMfaChallenge}
            data-testid="platform-mfa-challenge-form"
          >
            <p className="auth-intro">
              Enter your 6-digit TOTP authenticator code for{" "}
              <strong>{flow.label}</strong>{" "}
              {useRecoveryMode ? "or switch back to TOTP." : "to complete sign-in."}
            </p>
            {!useRecoveryMode ? (
              <label className="form-field">
                6-digit TOTP code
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
                Single-use recovery code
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
                onClick={resetToLogin}
                disabled={isSubmitting}
              >
                Back
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting}
                data-testid="platform-mfa-submit"
              >
                <Icon name="shield" />
                <span>{isSubmitting ? "Completing…" : "Verify & Sign In"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
