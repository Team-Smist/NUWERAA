import { useCallback, useEffect, useRef, useState } from "react";
import type { JSX } from "react";
import type {
  PlanVersionSummaryDto,
  ResolvedPlatformActorContext,
  TenantSubscriptionEligibilityResponseDto,
  TenantSummaryDto,
} from "@nuweraa/shared";
import {
  ApiRequestError,
  getTenantSubscriptionEligibility,
  isSessionInvalidationErrorCode,
  listPlatformPlans,
  listPlatformTenants,
  type ParsedApiError,
} from "../api";
import { Icon } from "./Icons";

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

function formatPriceUsd(priceAmount: string | null, currency: string): string {
  if (priceAmount === null) {
    return "Unset (D-040)";
  }
  const num = Number(priceAmount);
  if (!Number.isFinite(num)) {
    return `${currency} ${priceAmount}`;
  }
  return `${currency} $${num.toFixed(2)}`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return "—";
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString();
}

function accessModeTone(
  mode: TenantSubscriptionEligibilityResponseDto["accessMode"],
): string {
  switch (mode) {
    case "FULL_ACCESS":
      return "tone-ready";
    case "READ_ONLY_GRACE":
      return "tone-degraded";
    case "SUSPENSION_RECOMMENDED":
      return "tone-unavailable";
    default:
      return "tone-neutral";
  }
}

export function BillingEligibilityPanel({
  actor,
  onSessionInvalidated,
}: {
  readonly actor: ResolvedPlatformActorContext;
  readonly onSessionInvalidated: (err: ParsedApiError) => void;
}): JSX.Element {
  const [plans, setPlans] = useState<readonly PlanVersionSummaryDto[]>([]);
  const [tenants, setTenants] = useState<readonly TenantSummaryDto[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");
  const [eligibilityResult, setEligibilityResult] =
    useState<TenantSubscriptionEligibilityResponseDto | null>(null);

  const [loadingBase, setLoadingBase] = useState<boolean>(true);
  const [baseError, setBaseError] = useState<string | null>(null);

  const [loadingEligibility, setLoadingEligibility] = useState<boolean>(false);
  const [eligibilityError, setEligibilityError] = useState<string | null>(null);

  const baseSeqRef = useRef<number>(0);
  const eligibilitySeqRef = useRef<number>(0);

  const loadBaseData = useCallback(async (): Promise<void> => {
    const seq = ++baseSeqRef.current;
    setLoadingBase(true);
    setBaseError(null);
    try {
      const [planRows, tenantRows] = await Promise.all([
        listPlatformPlans(),
        listPlatformTenants(),
      ]);
      if (seq !== baseSeqRef.current) return;
      setPlans(planRows);
      setTenants(tenantRows);
      setSelectedTenantId((current) => {
        if (current && tenantRows.some((t) => t.id === current)) {
          return current;
        }
        return tenantRows.length > 0 ? tenantRows[0].id : "";
      });
    } catch (err: unknown) {
      if (seq !== baseSeqRef.current) return;
      const parsed = toParsedError(
        err,
        "Unable to load configured plans and tenants.",
      );
      if (isSessionInvalidationErrorCode(parsed.code)) {
        onSessionInvalidated(parsed);
        return;
      }
      setBaseError(`${parsed.code}: ${parsed.message}`);
    } finally {
      if (seq === baseSeqRef.current) {
        setLoadingBase(false);
      }
    }
  }, [onSessionInvalidated]);

  const loadEligibility = useCallback(
    async (tenantId: string): Promise<void> => {
      const normalized = tenantId.trim();
      if (!normalized) {
        setEligibilityResult(null);
        setEligibilityError(null);
        return;
      }

      const seq = ++eligibilitySeqRef.current;
      setLoadingEligibility(true);
      setEligibilityError(null);
      try {
        const result = await getTenantSubscriptionEligibility(normalized);
        if (seq !== eligibilitySeqRef.current) return;
        setEligibilityResult(result);
      } catch (err: unknown) {
        if (seq !== eligibilitySeqRef.current) return;
        const parsed = toParsedError(
          err,
          "Unable to load tenant subscription eligibility.",
        );
        if (isSessionInvalidationErrorCode(parsed.code)) {
          onSessionInvalidated(parsed);
          return;
        }
        setEligibilityResult(null);
        setEligibilityError(`${parsed.code}: ${parsed.message}`);
      } finally {
        if (seq === eligibilitySeqRef.current) {
          setLoadingEligibility(false);
        }
      }
    },
    [onSessionInvalidated],
  );

  useEffect(() => {
    void loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    if (selectedTenantId) {
      void loadEligibility(selectedTenantId);
    } else {
      setEligibilityResult(null);
      setEligibilityError(null);
    }
  }, [selectedTenantId, loadEligibility]);

  const selectedTenant =
    tenants.find((t) => t.id === selectedTenantId) ?? null;

  const providerLabel = eligibilityResult
    ? eligibilityResult.providerConfigured
      ? "Configured"
      : "Offline fallback"
    : "PayHere";

  const providerSubtext = eligibilityResult
    ? eligibilityResult.providerConfigured
      ? "PayHere credentials detected via server environment."
      : "PAYHERE_* credentials absent (D-057 offline fallback active)."
    : "Select a tenant to inspect live provider configuration status.";

  return (
    <>
      <div className="subscription-summary-grid">
        <article className="metric-card">
          <div className="metric-top">
            <span>ACCESS MODE</span>
            <span className="metric-icon">
              <Icon name="subscriptions" />
            </span>
          </div>
          <strong className="metric-text">
            {loadingEligibility
              ? "Checking…"
              : eligibilityResult
                ? eligibilityResult.accessMode
                : "No selection"}
          </strong>
          <p>
            {eligibilityResult
              ? `Billing state: ${eligibilityResult.eligibility.billingState}`
              : "Derived from verified subscription facts (D-10)."}
          </p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span>CONFIGURED PLANS</span>
            <span className="metric-icon">
              <Icon name="overview" />
            </span>
          </div>
          <strong className="metric-text">
            {loadingBase ? "Loading…" : `${plans.length}`}
          </strong>
          <p>Active DB-configured USD plan versions (D-040).</p>
        </article>

        <article className="metric-card">
          <div className="metric-top">
            <span>PAYMENT PROVIDER</span>
            <span className="metric-icon">
              <Icon name="shield" />
            </span>
          </div>
          <strong className="metric-text">{providerLabel}</strong>
          <p>{providerSubtext}</p>
        </article>
      </div>

      {baseError && (
        <div className="api-error-banner" role="alert">
          <strong>Failed to load billing overview:</strong> {baseError}
        </div>
      )}

      <section className="surface subscription-surface">
        <div className="surface-toolbar">
          <div>
            <h2>Tenant subscription eligibility</h2>
            <p>
              Read-only D-10 eligibility facts scoped to{" "}
              <code>{actor.role}</code> — never mutates tenant lifecycle state
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            disabled={loadingBase || loadingEligibility}
            onClick={() => {
              void loadBaseData();
              if (selectedTenantId) {
                void loadEligibility(selectedTenantId);
              }
            }}
          >
            {loadingBase || loadingEligibility ? "Refreshing…" : "Refresh"}
          </button>
        </div>

        <div className="subscription-guidance">
          <label className="form-field" style={{ margin: 0, maxWidth: 420 }}>
            Inspect tenant
            <select
              value={selectedTenantId}
              disabled={loadingBase || tenants.length === 0}
              onChange={(event) => setSelectedTenantId(event.target.value)}
            >
              {tenants.length === 0 ? (
                <option value="">No tenants available</option>
              ) : (
                tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.displayName} ({tenant.code}) · {tenant.lifecycleState}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        {eligibilityError && (
          <div
            className="api-error-banner"
            role="alert"
            style={{ margin: "16px 20px" }}
          >
            <strong>Eligibility lookup failed:</strong> {eligibilityError}
          </div>
        )}

        {loadingEligibility ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="clock" />
            </div>
            <h3>Loading subscription eligibility…</h3>
            <p>Fetching live data from /api/v1/platform/tenants/…</p>
          </div>
        ) : !selectedTenantId ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="subscriptions" />
            </div>
            <h3>No tenant selected</h3>
            <p>
              {loadingBase
                ? "Loading tenants from the platform API…"
                : "No platform tenants are available within your current scope."}
            </p>
          </div>
        ) : eligibilityResult ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>TENANT</th>
                  <th>PLAN</th>
                  <th>BILLING STATE</th>
                  <th>ACCESS MODE</th>
                  <th>CONSENT</th>
                  <th>PERIOD / GRACE END</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>
                      {selectedTenant
                        ? `${selectedTenant.displayName} (${selectedTenant.code})`
                        : selectedTenantId}
                    </strong>
                    <br />
                    <small>{selectedTenantId}</small>
                  </td>
                  <td>
                    {eligibilityResult.planVersion ? (
                      <>
                        <strong>{eligibilityResult.planVersion.displayName}</strong>{" "}
                        <small>
                          ({eligibilityResult.planVersion.billingFrequency} ·{" "}
                          {formatPriceUsd(
                            eligibilityResult.planVersion.priceAmount,
                            eligibilityResult.planVersion.currency,
                          )}
                          )
                        </small>
                      </>
                    ) : (
                      <span>No active subscription</span>
                    )}
                  </td>
                  <td>
                    <code>{eligibilityResult.eligibility.billingState}</code>
                  </td>
                  <td>
                    <span
                      className={`status-pill ${accessModeTone(eligibilityResult.accessMode)}`}
                    >
                      {eligibilityResult.accessMode}
                    </span>
                  </td>
                  <td>
                    {eligibilityResult.paymentConsentRecorded
                      ? "Authorized"
                      : "Not recorded"}
                  </td>
                  <td>
                    <div>
                      Period:{" "}
                      {formatDateTime(
                        eligibilityResult.eligibility.currentPeriodEndsAt,
                      )}
                    </div>
                    {eligibilityResult.eligibility.graceEndsAt && (
                      <small>
                        Grace:{" "}
                        {formatDateTime(eligibilityResult.eligibility.graceEndsAt)}
                      </small>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="subscription-guidance">
              <p>
                <strong>Evaluated at:</strong>{" "}
                {formatDateTime(eligibilityResult.eligibility.evaluatedAt)} ·{" "}
                <strong>Recommends suspension:</strong>{" "}
                {eligibilityResult.eligibility.recommendsPaymentSuspension
                  ? "Yes"
                  : "No"}{" "}
                · <strong>Can reverse payment suspension:</strong>{" "}
                {eligibilityResult.eligibility.canReversePaymentSuspension
                  ? "Yes"
                  : "No"}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      <section className="surface plan-config-surface">
        <div className="surface-toolbar">
          <div>
            <h2>Active plans</h2>
            <p>
              Loaded directly from <code>GET /api/v1/platform/plans</code> (D-040
              DB-configurable USD catalog)
            </p>
          </div>
          <span className="count-label">
            {loadingBase ? "LOADING" : `${plans.length} VERSION(S)`}
          </span>
        </div>

        {loadingBase ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="clock" />
            </div>
            <h3>Loading configured plans…</h3>
            <p>Querying active PlanVersion records from PostgreSQL.</p>
          </div>
        ) : plans.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="subscriptions" />
            </div>
            <h3>No active plans configured</h3>
            <p>
              No active <code>Plan</code> / <code>PlanVersion</code> records were
              returned by the API. Pricing is never hard-coded in the UI (D-040).
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>PLAN</th>
                  <th>CODE</th>
                  <th>VERSION</th>
                  <th>FREQUENCY</th>
                  <th>PRICE (USD)</th>
                  <th>TRIAL</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => (
                  <tr key={plan.planVersionId}>
                    <td>
                      <strong>{plan.displayName}</strong>
                    </td>
                    <td>
                      <code>{plan.planCode}</code>
                    </td>
                    <td>v{plan.versionNo}</td>
                    <td>{plan.billingFrequency}</td>
                    <td>{formatPriceUsd(plan.priceAmount, plan.currency)}</td>
                    <td>{plan.trialDays} days</td>
                    <td>{plan.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="plan-config-copy">
          <p>
            Plan creation and effective-dated price updates remain governed by
            approved write APIs (not exposed in this read-only Demo 04 panel).
          </p>
          <span className="pending-pill">READ-ONLY · DEMO 04</span>
        </div>
      </section>
    </>
  );
}
