import { useState } from "react";
import type { FormEvent, JSX } from "react";
import type { MfaEnrollResponseDto } from "@nuweraa/shared";
import {
  ApiRequestError,
  challengeCustomerMfa,
  enrollCustomerMfa,
  loginCustomer,
  verifyCustomerMfa,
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
    default:
      return null;
  }
}

export function CustomerAuthPanel({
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
      const loginResult = await loginCustomer({
        email: email.trim(),
        password,
      });
      setPassword("");

      if (loginResult.nextStep === "MFA_ENROLL") {
        const enrollment = await enrollCustomerMfa({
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
          message: "Unexpected error during customer sign-in.",
        });
      }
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

  const errorHint = visibleError ? formatApiErrorHint(visibleError.code) : null;

  return (
    <section
      className="surface auth-card"
      aria-labelledby="customer-auth-heading"
      data-testid="customer-auth-panel"
    >
      <div className="auth-card-header">
        <span className="section-icon-box">
          <Icon name="lock" />
        </span>
        <div>
          <p className="eyebrow">CUSTOMER IDENTITY DOMAIN</p>
          <h2 id="customer-auth-heading">
            {flow.step === "LOGIN" && "Sign in to NUWERAA Customer Web"}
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
              onClick={resetToLogin}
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
