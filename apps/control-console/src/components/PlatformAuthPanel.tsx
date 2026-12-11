import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type { MfaEnrollResponseDto } from "@nuweraa/shared";
import {
  ApiRequestError,
  challengePlatformMfa,
  enrollPlatformMfa,
  loginPlatform,
  verifyPlatformMfa,
  type ParsedApiError,
} from "../api";
import { Icon } from "./Icons";

type AuthFlowStep =
  | { readonly step: "LOGIN" }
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

function formatPlatformErrorHint(code: string): string | null {
  switch (code) {
    case "IDENTITY_DOMAIN_MISMATCH":
      return "Customer accounts (User) cannot sign in to Control Console. PlatformOperator credentials are strictly isolated (D-02 / D-08).";
    case "ACCOUNT_LOCKED":
      return "This PlatformOperator account is locked. Contact a Platform Super Admin for audited recovery.";
    case "ACCOUNT_DEACTIVATED":
      return "This PlatformOperator account has been deactivated.";
    default:
      return null;
  }
}

export function PlatformAuthPanel({
  initialSessionNotice,
  onAuthenticated,
}: {
  readonly initialSessionNotice: ParsedApiError | null;
  readonly onAuthenticated: () => Promise<void>;
}): JSX.Element {
  const [flow, setFlow] = useState<AuthFlowStep>({ step: "LOGIN" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

  function resetToLogin(): void {
    setFlow({ step: "LOGIN" });
    setPassword("");
    setTotpCode("");
    setRecoveryCode("");
    setUseRecoveryMode(false);
    setError(null);
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const loginResult = await loginPlatform({
        email: email.trim(),
        password,
      });
      setPassword("");

      if (loginResult.nextStep === "MFA_ENROLL") {
        const enrollment = await enrollPlatformMfa({
          challengeToken: loginResult.challengeToken,
        });
        setFlow({
          step: "MFA_ENROLL",
          email: email.trim(),
          challengeToken: loginResult.challengeToken,
          challengeExpiresAt: loginResult.challengeExpiresAt,
          enrollment,
        });
      } else {
        setFlow({
          step: "MFA_CHALLENGE",
          email: email.trim(),
          challengeToken: loginResult.challengeToken,
          challengeExpiresAt: loginResult.challengeExpiresAt,
        });
      }
    } catch (err: unknown) {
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
          message: "Unexpected error during platform sign-in.",
        });
      }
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
        email: flow.email,
        recoveryCodes: verified.recoveryCodes,
        sessionExpiresAt: verified.sessionExpiresAt,
      });
    } catch (err: unknown) {
      if (err instanceof ApiRequestError) {
        setError({
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        });
      }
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
      if (err instanceof ApiRequestError) {
        setError({
          status: err.status,
          code: err.code,
          message: err.message,
          traceId: err.traceId,
        });
      }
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
            {flow.step === "LOGIN" && "Platform Operator Sign-In"}
            {flow.step === "MFA_ENROLL" && "Enroll Platform TOTP MFA"}
            {flow.step === "MFA_RECOVERY_CODES" && "Save One-Time Recovery Codes"}
            {flow.step === "MFA_CHALLENGE" && "Operator Two-Factor Verification"}
          </h2>
          <p>
            Consumes Member 02&apos;s shared <code>/api/v1/auth/platform/*</code>{" "}
            identity contract (<code>PlatformOperator</code> domain only).
          </p>
        </div>
        <span className="count-label">MFA REQUIRED</span>
      </div>

      <div className="platform-auth-body">
        {visibleError && (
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

        {flow.step === "LOGIN" && (
          <form
            onSubmit={handleLoginSubmit}
            data-testid="platform-login-form"
          >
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

        {flow.step === "MFA_ENROLL" && (
          <form
            onSubmit={handleVerifyEnrollment}
            data-testid="platform-mfa-enroll-form"
          >
            <p className="auth-intro">
              Mandatory TOTP MFA enrollment is required for{" "}
              <strong>{flow.email}</strong> before a Control Console session is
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
              MFA is verified for <strong>{flow.email}</strong>. Store these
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
              <strong>{flow.email}</strong>{" "}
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
