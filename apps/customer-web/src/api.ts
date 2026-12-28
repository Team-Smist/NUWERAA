import {
  API_VERSION,
  evaluateReadinessStatus,
  type AccountRecoveryStatusResponseDto,
  type AiInsightResponseDto,
  type ApiErrorBody,
  type AuthLoginResponseDto,
  type BootstrapResponseDto,
  type CreateCustomerInvitationRequestDto,
  type CustomerBootstrapRequestDto,
  type CustomerInvitationSummaryDto,
  type CustomerKpiDashboardResponseDto,
  type CustomerLoginRequestDto,
  type CustomerMembershipViewDto,
  type CustomerSessionResponseDto,
  type CustomerUserSummaryDto,
  type DependencyHealthState,
  type HealthLivenessResponseDto,
  type HealthReadinessChecksDto,
  type InitiateAccountRecoveryRequestDto,
  type InvitationCreatedResponseDto,
  type KpiAssignmentHistoryResponseDto,
  type LogoutResponseDto,
  type MfaChallengeRequestDto,
  type MfaChallengeResponseDto,
  type MfaEnrollRequestDto,
  type MfaEnrollResponseDto,
  type MfaVerifyEnrollmentRequestDto,
  type MfaVerifyEnrollmentResponseDto,
  type OrganizationContextDto,
  type OrganizationUnitNodeDto,
  type RedeemAccountRecoveryRequestDto,
  type RedeemInvitationRequestDto,
  type RedeemInvitationResponseDto,
  type ResolvedCustomerActorContext,
  type TeamScopeDto,
  type TriggerKpiEvaluationRequestDto,
  type TriggerKpiEvaluationResponseDto,
} from "@nuweraa/shared";

const RAW_API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";
const API_BASE = RAW_API_BASE.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export function isCustomerInvitationDeliveryEnabled(): boolean {
  return import.meta.env.VITE_CUSTOMER_INVITATION_DELIVERY_ENABLED === "true";
}

export interface ParsedApiError {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly traceId?: string;
}

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly traceId?: string;

  constructor(parsed: ParsedApiError) {
    super(parsed.message);
    this.name = "ApiRequestError";
    this.status = parsed.status;
    this.code = parsed.code;
    this.traceId = parsed.traceId;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    isRecord(value) &&
    typeof value.code === "string" &&
    typeof value.message === "string"
  );
}

async function readJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function parseApiError(
  response: Response,
  fallbackMessage: string,
): Promise<ParsedApiError> {
  const body = await readJsonSafe(response);
  if (isRecord(body) && isApiErrorBody(body.error)) {
    const err = body.error;
    return {
      status: response.status,
      code: err.code,
      message: err.message,
      ...(typeof err.traceId === "string" ? { traceId: err.traceId } : {}),
    };
  }
  if (isRecord(body) && typeof body.message === "string") {
    return {
      status: response.status,
      code: typeof body.code === "string" ? body.code : `HTTP_${response.status}`,
      message: body.message,
    };
  }
  return {
    status: response.status,
    code: `HTTP_${response.status}`,
    message: fallbackMessage,
  };
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  fallbackError: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiRequestError({
      status: 0,
      code: "API_UNREACHABLE",
      message: "Unable to reach the NUWERAA API. Verify that the API server is running.",
    });
  }

  if (!response.ok) {
    throw new ApiRequestError(await parseApiError(response, fallbackError));
  }

  const data = await readJsonSafe(response);
  if (data === null) {
    throw new ApiRequestError({
      status: response.status,
      code: "INVALID_RESPONSE",
      message: "API returned an empty or invalid JSON response.",
    });
  }
  return data as T;
}

/* -------------------------------------------------------------------------- */
/* Truthful Runtime Health (`GET /api/v1/health/live` & `/health/ready`)      */
/* -------------------------------------------------------------------------- */

export type RuntimeHealthUiState = "loading" | "ready" | "degraded" | "unavailable";

export type DependencyDisplayState = DependencyHealthState | "unknown";

export interface RuntimeHealthChecksView {
  readonly database: DependencyDisplayState;
  readonly worker: DependencyDisplayState;
  readonly scheduler: DependencyDisplayState;
}

export interface RuntimeHealthSnapshot {
  readonly state: RuntimeHealthUiState;
  readonly apiLive: boolean;
  readonly apiStatusLabel: string;
  readonly readinessStatus: "ready" | "not_ready" | "degraded" | "unreachable";
  readonly checks: RuntimeHealthChecksView;
  readonly failureReasons: readonly string[];
  readonly lastCheckedAt: string | null;
  readonly lastSuccessfulCheckAt: string | null;
}

interface RawReadinessPayload {
  readonly status?: "ready" | "not_ready" | "degraded";
  readonly service?: string;
  readonly checks?: Partial<HealthReadinessChecksDto>;
  readonly checkedAt?: string;
  readonly failureReasons?: readonly string[];
  readonly reason?: string;
}

function isDependencyState(value: unknown): value is DependencyHealthState {
  return (
    value === "up" ||
    value === "down" ||
    value === "degraded" ||
    value === "not_integrated"
  );
}

function extractFailureReasons(payload: RawReadinessPayload | null): string[] {
  if (!payload) return [];
  const reasons: string[] = [];
  if (Array.isArray(payload.failureReasons)) {
    for (const item of payload.failureReasons) {
      if (typeof item === "string" && item.trim().length > 0) {
        reasons.push(item.trim());
      }
    }
  }
  if (reasons.length === 0 && typeof payload.reason === "string" && payload.reason.trim().length > 0) {
    reasons.push(payload.reason.trim());
  }
  return reasons;
}

export async function fetchRuntimeHealth(
  previousLastSuccessfulCheckAt: string | null,
): Promise<RuntimeHealthSnapshot> {
  const [liveResult, readyResult] = await Promise.allSettled([
    fetch(apiUrl(`/api/${API_VERSION}/health/live`), {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    }),
    fetch(apiUrl(`/api/${API_VERSION}/health/ready`), {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    }),
  ]);

  let apiLive = false;
  let liveCheckedAt: string | null = null;
  let liveServiceLabel = "Unreachable";

  if (liveResult.status === "fulfilled" && liveResult.value.ok) {
    const livePayload = (await readJsonSafe(liveResult.value)) as Partial<HealthLivenessResponseDto> | null;
    if (livePayload && livePayload.status === "ok") {
      apiLive = true;
      liveCheckedAt = typeof livePayload.checkedAt === "string" ? livePayload.checkedAt : null;
      liveServiceLabel = typeof livePayload.service === "string" ? `${livePayload.service} (live)` : "Live";
    }
  }

  // If readiness returned a response (including HTTP 503), parse its JSON body first.
  let readyResponse: Response | null = null;
  let readyPayload: RawReadinessPayload | null = null;
  if (readyResult.status === "fulfilled") {
    readyResponse = readyResult.value;
    const parsed = await readJsonSafe(readyResponse);
    if (isRecord(parsed)) {
      readyPayload = parsed as RawReadinessPayload;
    }
  }

  if (!apiLive && !readyResponse) {
    return {
      state: "unavailable",
      apiLive: false,
      apiStatusLabel: "API unreachable",
      readinessStatus: "unreachable",
      checks: {
        database: "unknown",
        worker: "unknown",
        scheduler: "unknown",
      },
      failureReasons: [
        "API liveness and readiness endpoints could not be reached.",
      ],
      lastCheckedAt: null,
      lastSuccessfulCheckAt: previousLastSuccessfulCheckAt,
    };
  }

  if (!apiLive && readyResponse && !readyPayload) {
    return {
      state: "unavailable",
      apiLive: false,
      apiStatusLabel: `API error (HTTP ${readyResponse.status})`,
      readinessStatus: "unreachable",
      checks: {
        database: "unknown",
        worker: "unknown",
        scheduler: "unknown",
      },
      failureReasons: [
        `Readiness endpoint returned HTTP ${readyResponse.status} without a structured health payload.`,
      ],
      lastCheckedAt: null,
      lastSuccessfulCheckAt: previousLastSuccessfulCheckAt,
    };
  }

  const rawChecks = readyPayload?.checks;
  const dbState: DependencyDisplayState = isDependencyState(rawChecks?.database)
    ? rawChecks.database
    : "unknown";
  const workerState: DependencyDisplayState = isDependencyState(rawChecks?.worker)
    ? rawChecks.worker
    : "unknown";
  const schedulerState: DependencyDisplayState = isDependencyState(rawChecks?.scheduler)
    ? rawChecks.scheduler
    : "unknown";

  const checks: RuntimeHealthChecksView = {
    database: dbState,
    worker: workerState,
    scheduler: schedulerState,
  };

  const serverCheckedAt =
    typeof readyPayload?.checkedAt === "string"
      ? readyPayload.checkedAt
      : liveCheckedAt;

  const failureReasons = extractFailureReasons(readyPayload);

  if (!readyResponse || !readyPayload || !rawChecks) {
    return {
      state: "degraded",
      apiLive,
      apiStatusLabel: apiLive ? liveServiceLabel : "Unreachable",
      readinessStatus: "degraded",
      checks,
      failureReasons:
        failureReasons.length > 0
          ? failureReasons
          : ["Readiness check did not return dependency details; failing closed."],
      lastCheckedAt: serverCheckedAt,
      lastSuccessfulCheckAt: previousLastSuccessfulCheckAt,
    };
  }

  const evaluatedStatus =
    dbState !== "unknown" && workerState !== "unknown"
      ? evaluateReadinessStatus({
          database: dbState,
          worker: workerState,
          ...(schedulerState !== "unknown" ? { scheduler: schedulerState } : {}),
        })
      : "not_ready";

  const isReady =
    apiLive &&
    readyResponse.ok &&
    readyPayload.status === "ready" &&
    evaluatedStatus === "ready";

  if (isReady) {
    return {
      state: "ready",
      apiLive: true,
      apiStatusLabel: liveServiceLabel,
      readinessStatus: "ready",
      checks,
      failureReasons: [],
      lastCheckedAt: serverCheckedAt,
      lastSuccessfulCheckAt: serverCheckedAt ?? previousLastSuccessfulCheckAt,
    };
  }

  const readinessStatus =
    readyPayload.status === "degraded" ? "degraded" : "not_ready";

  if (failureReasons.length === 0) {
    failureReasons.push(
      readyResponse.status === 503
        ? "One or more required runtime dependencies are not ready (HTTP 503)."
        : `Readiness status is ${readinessStatus}.`,
    );
  }

  return {
    state: "degraded",
    apiLive,
    apiStatusLabel: apiLive ? liveServiceLabel : "Live check failed",
    readinessStatus,
    checks,
    failureReasons,
    lastCheckedAt: serverCheckedAt,
    lastSuccessfulCheckAt: previousLastSuccessfulCheckAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Customer Authentication (`/api/v1/auth/customer/*`)                        */
/* -------------------------------------------------------------------------- */

export type CustomerActorView = ResolvedCustomerActorContext & {
  readonly fullName?: string;
  readonly organizationName?: string;
};

export interface CustomerSessionView {
  readonly authenticated: true;
  readonly actor: CustomerActorView;
  readonly sessionExpiresAt: string;
}

export type CustomerSessionProbeResult =
  | {
      readonly status: "authenticated";
      readonly session: CustomerSessionView;
    }
  | {
      readonly status: "unauthenticated";
      readonly error: ParsedApiError | null;
    }
  | {
      readonly status: "unreachable";
      readonly error: ParsedApiError;
    };

export async function probeCustomerSession(): Promise<CustomerSessionProbeResult> {
  let response: Response;
  try {
    response = await fetch(apiUrl(`/api/${API_VERSION}/auth/customer/session`), {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    return {
      status: "unreachable",
      error: {
        status: 0,
        code: "API_UNREACHABLE",
        message: "Unable to verify session because the API server is unreachable.",
      },
    };
  }

  if (response.ok) {
    const data = (await readJsonSafe(response)) as CustomerSessionResponseDto | null;
    if (data && data.authenticated === true && isRecord(data.actor)) {
      return {
        status: "authenticated",
        session: data as CustomerSessionView,
      };
    }
    return {
      status: "unauthenticated",
      error: {
        status: response.status,
        code: "INVALID_SESSION_RESPONSE",
        message: "Session endpoint returned an unexpected payload.",
      },
    };
  }

  const parsedError = await parseApiError(
    response,
    "Authentication is required to access the customer workspace.",
  );

  // 401/403 indicates unauthenticated / mismatched domain / deactivated / suspended constraint
  if (response.status === 401 || response.status === 403 || response.status === 423) {
    return {
      status: "unauthenticated",
      error: parsedError,
    };
  }

  return {
    status: "unreachable",
    error: parsedError,
  };
}

export function loginCustomer(
  dto: CustomerLoginRequestDto,
): Promise<AuthLoginResponseDto> {
  return requestJson<AuthLoginResponseDto>(
    `/api/${API_VERSION}/auth/customer/login`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Customer sign-in failed.",
  );
}

export function bootstrapCustomer(
  dto: CustomerBootstrapRequestDto,
): Promise<BootstrapResponseDto> {
  return requestJson<BootstrapResponseDto>(
    `/api/${API_VERSION}/auth/customer/bootstrap`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Customer Super Admin bootstrap failed.",
  );
}

export function redeemCustomerInvitation(
  dto: RedeemInvitationRequestDto,
): Promise<RedeemInvitationResponseDto> {
  return requestJson<RedeemInvitationResponseDto>(
    `/api/${API_VERSION}/auth/customer/invitations/redeem`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Invitation redemption failed.",
  );
}

export function initiateCustomerRecovery(
  dto: InitiateAccountRecoveryRequestDto,
): Promise<AccountRecoveryStatusResponseDto> {
  return requestJson<AccountRecoveryStatusResponseDto>(
    `/api/${API_VERSION}/auth/customer/recovery/initiate`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to initiate account recovery.",
  );
}

export function redeemCustomerRecovery(
  dto: RedeemAccountRecoveryRequestDto,
): Promise<AuthLoginResponseDto> {
  return requestJson<AuthLoginResponseDto>(
    `/api/${API_VERSION}/auth/customer/recovery/redeem`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Account recovery redemption failed.",
  );
}

export function enrollCustomerMfa(
  dto: MfaEnrollRequestDto,
): Promise<MfaEnrollResponseDto> {
  return requestJson<MfaEnrollResponseDto>(
    `/api/${API_VERSION}/auth/customer/mfa/enroll`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to start TOTP MFA enrollment.",
  );
}

export function verifyCustomerMfa(
  dto: MfaVerifyEnrollmentRequestDto,
): Promise<MfaVerifyEnrollmentResponseDto> {
  return requestJson<MfaVerifyEnrollmentResponseDto>(
    `/api/${API_VERSION}/auth/customer/mfa/verify`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "MFA verification failed.",
  );
}

export function challengeCustomerMfa(
  dto: MfaChallengeRequestDto,
): Promise<MfaChallengeResponseDto> {
  return requestJson<MfaChallengeResponseDto>(
    `/api/${API_VERSION}/auth/customer/mfa/challenge`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "MFA challenge failed.",
  );
}

export function logoutCustomer(): Promise<LogoutResponseDto> {
  return requestJson<LogoutResponseDto>(
    `/api/${API_VERSION}/auth/customer/logout`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
    "Sign-out failed.",
  );
}

/* -------------------------------------------------------------------------- */
/* Member 04 Alerts, Follow-Up, Root Cause, Audit & Exports                   */
/* -------------------------------------------------------------------------- */

export type AlertLifecycleState = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
export type FollowUpStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "BLOCKED"
  | "COMPLETED";

export interface AlertItemView {
  readonly id: string;
  readonly lifecycleState: AlertLifecycleState;
  readonly createdAt: string;
  readonly acknowledgedAt: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionReason: string | null;
  readonly escalationLevel: number;
  readonly followUpRequired: boolean;
  readonly breach: {
    readonly id: string;
    readonly type: string;
    readonly detectedAt: string;
    readonly configVersion: string;
  } | null;
  readonly assignment: {
    readonly id: string;
    readonly targetType: string;
    readonly organizationUnitId: string | null;
    readonly teamId: string | null;
    readonly memberUserId: string | null;
  };
  readonly followUp: {
    readonly id: string;
    readonly status: FollowUpStatus;
    readonly summary: string | null;
    readonly requiredForResolution: boolean;
    readonly updatedAt: string;
  } | null;
  readonly rootCause: {
    readonly id: string;
    readonly category: string | null;
    readonly note: string;
    readonly updatedAt: string | null;
  } | null;
  readonly escalations?: readonly {
    readonly id: string;
    readonly escalationLevel: number;
    readonly escalatedAt: string;
    readonly reason: string | null;
  }[];
  readonly comments?: readonly {
    readonly id: string;
    readonly commentType: "COMMENT" | "MEMBER_CONTEXT";
    readonly body: string;
    readonly authorUserId: string;
    readonly authorName: string | null;
    readonly createdAt: string;
  }[];
  readonly evidence?: readonly {
    readonly id: string;
    readonly uploadedByName: string | null;
    readonly createdAt: string;
    readonly fileName: string | null;
    readonly mediaType: string | null;
    readonly sizeBytes: number;
    readonly scanStatus: string;
  }[];
}

export interface RootCauseCategoryView {
  readonly id: string | null;
  readonly name: string;
  readonly isDefault: boolean;
}

export interface AlertAuditEventView {
  readonly id: string;
  readonly actorDomain: string;
  readonly actorUserId: string | null;
  readonly systemActorKey: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly outcome: string;
  readonly reason: string | null;
  readonly correlationId: string;
  readonly metadata: Record<string, unknown>;
  readonly occurredAt: string;
}

export interface CustomerNotificationView {
  readonly id: string;
  readonly notificationType: string;
  readonly title: string;
  readonly bodySummary: string | null;
  readonly createdAt: string;
  readonly readAt: string | null;
}

export interface AlertExportResult {
  readonly jobId: string;
  readonly format?: "CSV" | "PDF";
  readonly mode: "SYNC" | "ASYNC";
  readonly status: string;
  readonly rowCount: number;
  readonly expiresAt: string;
  readonly filename?: string;
  readonly contentType?: string;
  readonly csvContent?: string;
  readonly pdfBase64?: string;
}

export interface AlertListPageView {
  readonly items: AlertItemView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export interface AlertSummaryView {
  readonly total: number;
  readonly open: number;
  readonly acknowledged: number;
  readonly resolved: number;
  readonly escalated: number;
  readonly unreadNotifications: number;
}

export function fetchCustomerAlertSummary(): Promise<AlertSummaryView> {
  return requestJson<AlertSummaryView>(
    `/api/${API_VERSION}/customer/alerts/summary`,
    { method: "GET" },
    "Unable to load alert summary statistics.",
  );
}

export function fetchCustomerAlerts(params?: {
  readonly state?: string;
  readonly breachType?: string;
  readonly page?: number;
  readonly pageSize?: number;
}): Promise<AlertListPageView> {
  const qs = new URLSearchParams();
  if (params?.state) qs.set("state", params.state);
  if (params?.breachType) qs.set("breachType", params.breachType);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<AlertListPageView>(
    `/api/${API_VERSION}/customer/alerts${suffix}`,
    { method: "GET" },
    "Unable to load alerts.",
  );
}

export function fetchRootCauseCategories(): Promise<RootCauseCategoryView[]> {
  return requestJson<RootCauseCategoryView[]>(
    `/api/${API_VERSION}/customer/alerts/root-cause-categories`,
    { method: "GET" },
    "Unable to load root cause categories.",
  );
}

export function acknowledgeCustomerAlert(alertId: string): Promise<AlertItemView> {
  return requestJson<AlertItemView>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/acknowledge`,
    { method: "POST", body: JSON.stringify({}) },
    "Unable to acknowledge alert.",
  );
}

export function upsertCustomerAlertFollowUp(
  alertId: string,
  payload: {
    readonly status: FollowUpStatus;
    readonly summary?: string;
    readonly requiredForResolution?: boolean;
  },
): Promise<AlertItemView> {
  return requestJson<AlertItemView>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/follow-up`,
    { method: "PUT", body: JSON.stringify(payload) },
    "Unable to save follow-up.",
  );
}

export function upsertCustomerAlertRootCause(
  alertId: string,
  payload: {
    readonly categoryId?: string | null;
    readonly categoryName?: string | null;
    readonly note: string;
  },
): Promise<AlertItemView> {
  return requestJson<AlertItemView>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/root-cause`,
    { method: "PUT", body: JSON.stringify(payload) },
    "Unable to save root cause.",
  );
}

export function resolveCustomerAlert(
  alertId: string,
  resolutionReason: string,
): Promise<AlertItemView> {
  return requestJson<AlertItemView>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/resolve`,
    { method: "POST", body: JSON.stringify({ resolutionReason }) },
    "Unable to resolve alert.",
  );
}

export function addCustomerAlertComment(
  alertId: string,
  payload: { readonly body: string; readonly commentType?: "COMMENT" | "MEMBER_CONTEXT" },
): Promise<AlertItemView> {
  return requestJson<AlertItemView>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/comments`,
    { method: "POST", body: JSON.stringify(payload) },
    "Unable to add comment.",
  );
}

export function addCustomerAlertEvidence(
  alertId: string,
  payload: { readonly fileName: string; readonly mediaType: string; readonly summary?: string },
): Promise<AlertItemView> {
  return requestJson<AlertItemView>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/evidence`,
    { method: "POST", body: JSON.stringify(payload) },
    "Unable to attach evidence.",
  );
}

export function fetchAlertAuditEvents(
  alertId: string,
): Promise<AlertAuditEventView[]> {
  return requestJson<AlertAuditEventView[]>(
    `/api/${API_VERSION}/customer/alerts/${encodeURIComponent(alertId)}/audit`,
    { method: "GET" },
    "Unable to load alert audit events.",
  );
}

export function fetchCustomerNotifications(): Promise<CustomerNotificationView[]> {
  return requestJson<CustomerNotificationView[]>(
    `/api/${API_VERSION}/customer/alerts/notifications`,
    { method: "GET" },
    "Unable to load notifications.",
  );
}

export function markCustomerNotificationRead(
  notificationId: string,
): Promise<{ readonly id: string; readonly readAt: string }> {
  return requestJson<{ readonly id: string; readonly readAt: string }>(
    `/api/${API_VERSION}/customer/alerts/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "POST", body: JSON.stringify({}) },
    "Unable to mark notification as read.",
  );
}

export function exportCustomerAlerts(
  format: "CSV" | "PDF" = "CSV",
): Promise<AlertExportResult> {
  return requestJson<AlertExportResult>(
    `/api/${API_VERSION}/customer/alerts/exports`,
    { method: "POST", body: JSON.stringify({ format }) },
    `Unable to export alerts (${format}).`,
  );
}

export const exportCustomerAlertsCsv = () => exportCustomerAlerts("CSV");

export interface CustomerExportJobView {
  readonly jobId: string;
  readonly format: "CSV" | "PDF";
  readonly status: string;
  readonly rowCount: number;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly expiresAt: string | null;
}

export function fetchCustomerExportJobs(): Promise<CustomerExportJobView[]> {
  return requestJson<CustomerExportJobView[]>(
    `/api/${API_VERSION}/customer/alerts/exports`,
    { method: "GET" },
    "Unable to load export jobs.",
  );
}

export function fetchCustomerExportJob(
  jobId: string,
): Promise<CustomerExportJobView> {
  return requestJson<CustomerExportJobView>(
    `/api/${API_VERSION}/customer/alerts/exports/${encodeURIComponent(jobId)}`,
    { method: "GET" },
    "Unable to load export job status.",
  );
}

export async function downloadCustomerExportJob(jobId: string): Promise<{
  readonly blob: Blob;
  readonly filename: string;
  readonly contentType: string;
}> {
  const response = await fetch(
    `/api/${API_VERSION}/customer/alerts/exports/${encodeURIComponent(jobId)}/download`,
    {
      method: "GET",
      credentials: "include",
    },
  );
  if (!response.ok) {
    throw await parseApiError(response, "Unable to download export.");
  }
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="([^"]+)"/i.exec(disposition);
  const filename = match?.[1] ?? `nuweraa-export-${jobId.slice(0, 8)}`;
  const blob = await response.blob();
  return { blob, filename, contentType };
}

export interface CustomerAuditEventPageView {
  readonly items: AlertAuditEventView[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export function fetchCustomerAuditEvents(params?: {
  readonly action?: string;
  readonly resourceType?: string;
  readonly outcome?: string;
  readonly page?: number;
  readonly pageSize?: number;
}): Promise<CustomerAuditEventPageView> {
  const qs = new URLSearchParams();
  if (params?.action) qs.set("action", params.action);
  if (params?.resourceType) qs.set("resourceType", params.resourceType);
  if (params?.outcome) qs.set("outcome", params.outcome);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson<CustomerAuditEventPageView>(
    `/api/${API_VERSION}/customer/audit-events${suffix}`,
    { method: "GET" },
    "Unable to load scoped audit events.",
  );
}

/* -------------------------------------------------------------------------- */
/* Demo 09 & Demo 10 Role/Scope-Aware KPI API (`/api/v1/customer/*`)          */
/* -------------------------------------------------------------------------- */

function buildOptionalBearerHeaders(
  token?: string | null,
): Record<string, string> {
  return token && token.trim().length > 0
    ? { Authorization: `Bearer ${token.trim()}` }
    : {};
}

export function fetchCustomerKpiDashboard(
  token?: string | null,
): Promise<CustomerKpiDashboardResponseDto> {
  return requestJson<CustomerKpiDashboardResponseDto>(
    `/api/${API_VERSION}/customer/dashboard/summary`,
    {
      method: "GET",
      cache: "no-store",
      headers: buildOptionalBearerHeaders(token),
    },
    "Failed to load role-scoped KPI dashboard summary.",
  );
}

export function fetchTeamKpis(
  token: string | null | undefined,
  teamId: string,
): Promise<CustomerKpiDashboardResponseDto> {
  return requestJson<CustomerKpiDashboardResponseDto>(
    `/api/${API_VERSION}/customer/teams/${encodeURIComponent(teamId)}/kpis`,
    {
      method: "GET",
      cache: "no-store",
      headers: buildOptionalBearerHeaders(token),
    },
    "Failed to load KPI data for the requested team.",
  );
}

export function fetchMyKpis(
  token?: string | null,
): Promise<CustomerKpiDashboardResponseDto> {
  return requestJson<CustomerKpiDashboardResponseDto>(
    `/api/${API_VERSION}/customer/me/kpis`,
    {
      method: "GET",
      cache: "no-store",
      headers: buildOptionalBearerHeaders(token),
    },
    "Failed to load personal KPI assignments.",
  );
}

export function fetchKpiAssignmentHistory(
  token: string | null | undefined,
  assignmentId: string,
): Promise<KpiAssignmentHistoryResponseDto> {
  return requestJson<KpiAssignmentHistoryResponseDto>(
    `/api/${API_VERSION}/customer/kpis/assignments/${encodeURIComponent(assignmentId)}/history`,
    {
      method: "GET",
      cache: "no-store",
      headers: buildOptionalBearerHeaders(token),
    },
    "Failed to load KPI observation and evaluation history.",
  );
}

export function requestKpiAiExplanation(
  token: string | null | undefined,
  observationId: string,
): Promise<AiInsightResponseDto> {
  return requestJson<AiInsightResponseDto>(
    `/api/${API_VERSION}/customer/kpis/observations/${encodeURIComponent(observationId)}/explain`,
    {
      method: "POST",
      headers: buildOptionalBearerHeaders(token),
      body: JSON.stringify({}),
    },
    "Failed to generate advisory AI explanation.",
  );
}

export function triggerKpiEvaluation(
  token: string | null | undefined,
  payload: TriggerKpiEvaluationRequestDto,
): Promise<TriggerKpiEvaluationResponseDto> {
  return requestJson<TriggerKpiEvaluationResponseDto>(
    `/api/${API_VERSION}/customer/kpis/evaluations`,
    {
      method: "POST",
      headers: buildOptionalBearerHeaders(token),
      body: JSON.stringify(payload),
    },
    "Failed to execute deterministic KPI evaluation.",
  );
}
export interface CustomerOrganizationContextResponseDto {
  readonly organization: OrganizationContextDto;
  readonly organizationUnits: readonly OrganizationUnitNodeDto[];
  readonly teams: readonly TeamScopeDto[];
}

export function getCustomerOrganizationContext(): Promise<CustomerOrganizationContextResponseDto> {
  return requestJson<CustomerOrganizationContextResponseDto>(
    `/api/${API_VERSION}/customer/organization`,
    { method: "GET" },
    "Unable to load organization context.",
  );
}

export function createCustomerInvitation(
  dto: CreateCustomerInvitationRequestDto,
): Promise<InvitationCreatedResponseDto> {
  return requestJson<InvitationCreatedResponseDto>(
    `/api/${API_VERSION}/auth/customer/invitations`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to create customer invitation.",
  );
}

export function listCustomerInvitations(): Promise<CustomerInvitationSummaryDto[]> {
  return requestJson<CustomerInvitationSummaryDto[]>(
    `/api/${API_VERSION}/auth/customer/invitations`,
    { method: "GET" },
    "Unable to load invitations.",
  );
}

export function resendCustomerInvitation(invitationId: string): Promise<InvitationCreatedResponseDto> {
  return requestJson<InvitationCreatedResponseDto>(
    `/api/${API_VERSION}/auth/customer/invitations/${encodeURIComponent(invitationId)}/resend`,
    { method: "POST" },
    "Unable to resend invitation.",
  );
}

export function revokeCustomerInvitation(invitationId: string): Promise<CustomerInvitationSummaryDto> {
  return requestJson<CustomerInvitationSummaryDto>(
    `/api/${API_VERSION}/auth/customer/invitations/${encodeURIComponent(invitationId)}/revoke`,
    { method: "POST" },
    "Unable to revoke invitation.",
  );
}

export function listCustomerUsers(): Promise<CustomerUserSummaryDto[]> {
  return requestJson<CustomerUserSummaryDto[]>(
    `/api/${API_VERSION}/auth/customer/users`,
    { method: "GET" },
    "Unable to load users.",
  );
}

export function listCustomerMemberships(): Promise<CustomerMembershipViewDto[]> {
  return requestJson<CustomerMembershipViewDto[]>(
    `/api/${API_VERSION}/auth/customer/memberships`,
    { method: "GET" },
    "Unable to load memberships.",
  );
}

export function listCustomerOrganizationUnits(): Promise<OrganizationUnitNodeDto[]> {
  return requestJson<OrganizationUnitNodeDto[]>(
    `/api/${API_VERSION}/customer/organization/units`,
    { method: "GET" },
    "Unable to load organization units.",
  );
}

export function fetchCustomerOrganizationUnits(): Promise<OrganizationUnitNodeDto[]> {
  return listCustomerOrganizationUnits();
}

export function createCustomerOrganizationUnit(dto: {
  readonly name: string;
  readonly unitType?: string;
  readonly parentUnitId?: string | null;
}): Promise<OrganizationUnitNodeDto> {
  return requestJson<OrganizationUnitNodeDto>(
    `/api/${API_VERSION}/customer/organization/units`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to create organization unit.",
  );
}

export function listCustomerTeams(): Promise<TeamScopeDto[]> {
  return requestJson<TeamScopeDto[]>(
    `/api/${API_VERSION}/customer/organization/teams`,
    { method: "GET" },
    "Unable to load teams.",
  );
}

export function fetchCustomerTeams(): Promise<TeamScopeDto[]> {
  return listCustomerTeams();
}

export function createCustomerTeam(dto: {
  readonly name: string;
  readonly organizationUnitId: string;
}): Promise<TeamScopeDto> {
  return requestJson<TeamScopeDto>(
    `/api/${API_VERSION}/customer/organization/teams`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to create team.",
  );
}

/* -------------------------------------------------------------------------- */
/* DEMO 06 Data Source Registration & Lifecycle (`/api/v1/data-sources`)      */
/* -------------------------------------------------------------------------- */

export type DataSourceLifecycleState =
  | "DRAFT"
  | "TESTING"
  | "ACTIVE"
  | "FAILED"
  | "DISABLED";

export type DataSourceConnectorType =
  | "CSV"
  | "EXCEL"
  | "POSTGRESQL"
  | "MYSQL"
  | "MSSQL"
  | "REST"
  | "GOOGLE_SHEETS";

export interface DataSourceView {
  readonly id: string;
  readonly name: string;
  readonly connectorType: DataSourceConnectorType | string;
  readonly lifecycleState: DataSourceLifecycleState | string;
  readonly createdAt: string;
  readonly activatedAt: string | null;
  readonly disabledAt: string | null;
}

export interface RegisterDataSourceRequest {
  readonly name: string;
  readonly connectorType: DataSourceConnectorType;
  readonly connectionConfig: Record<string, unknown>;
}

export interface ValidateDataSourceResponseView {
  readonly dataSource: DataSourceView;
  readonly validation: {
    readonly scope: "CONNECTOR_CONFIGURATION";
    readonly outcome: "PASSED" | "FAILED";
    readonly checkedAt: string;
    readonly errors: readonly string[];
  };
}

export interface DataSourceCredentialStatusView {
  readonly dataSourceId: string;
  readonly credentialStatus: "CONFIGURED" | "NOT_CONFIGURED";
}

export interface DataSourceConnectionTestResultView {
  readonly success: boolean;
  readonly testedAt: string;
  readonly latencyMs: number;
  readonly message: string;
  readonly errorCode?: string;
  readonly sanitizedError?: string;
  readonly schemaDiscovered?: readonly {
    readonly fieldName: string;
    readonly physicalDataType: string;
    readonly nullable: boolean;
    readonly tableName?: string;
    readonly namespaceName?: string;
  }[];
}

export interface TestDataSourceConnectionResponseView {
  readonly dataSource: DataSourceView;
  readonly connectionTest: DataSourceConnectionTestResultView;
}

export interface DataSourceActivationRequestView {
  readonly id: string;
  readonly dataSourceId: string;
  readonly validationRunId: string | null;
  readonly status: string;
  readonly requestedAt: string;
  readonly reviewedAt: string | null;
  readonly requestNote: string | null;
  readonly reviewNote: string | null;
}

export function fetchDataSources(): Promise<DataSourceView[]> {
  return requestJson<DataSourceView[]>(
    `/api/${API_VERSION}/data-sources`,
    { method: "GET", cache: "no-store" },
    "Unable to load data sources.",
  );
}

export function registerDataSource(
  dto: RegisterDataSourceRequest,
): Promise<DataSourceView> {
  return requestJson<DataSourceView>(
    `/api/${API_VERSION}/data-sources`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to register data source.",
  );
}

export function validateDataSource(
  dataSourceId: string,
): Promise<ValidateDataSourceResponseView> {
  return requestJson<ValidateDataSourceResponseView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/validate`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
    "Unable to validate connector configuration.",
  );
}

export function testDataSourceConnection(
  dataSourceId: string,
): Promise<TestDataSourceConnectionResponseView> {
  return requestJson<TestDataSourceConnectionResponseView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/connection-test`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
    "Unable to run data source connection test.",
  );
}

export function saveDataSourceCredentials(
  dataSourceId: string,
  credentials: Readonly<Record<string, string>>,
): Promise<DataSourceCredentialStatusView> {
  return requestJson<DataSourceCredentialStatusView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/credentials`,
    {
      method: "POST",
      body: JSON.stringify({ credentials }),
    },
    "Unable to store data source credentials.",
  );
}

export function fetchDataSourceCredentialStatus(
  dataSourceId: string,
): Promise<DataSourceCredentialStatusView> {
  return requestJson<DataSourceCredentialStatusView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/credentials`,
    { method: "GET", cache: "no-store" },
    "Unable to load credential status.",
  );
}

export function requestDataSourceActivation(
  dataSourceId: string,
  payload: { readonly validationRunId?: string; readonly requestNote?: string } = {},
): Promise<DataSourceActivationRequestView> {
  return requestJson<DataSourceActivationRequestView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/activation-requests`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    "Unable to request data source activation.",
  );
}

export function fetchDataSourceActivationRequests(
  dataSourceId: string,
): Promise<DataSourceActivationRequestView[]> {
  return requestJson<DataSourceActivationRequestView[]>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/activation-requests`,
    { method: "GET", cache: "no-store" },
    "Unable to load activation requests.",
  );
}

export function reviewDataSourceActivationRequest(
  dataSourceId: string,
  requestId: string,
  payload: { readonly decision: "APPROVED" | "REJECTED"; readonly reviewNote?: string },
): Promise<{ readonly request: DataSourceActivationRequestView; readonly dataSource: DataSourceView }> {
  return requestJson<{ readonly request: DataSourceActivationRequestView; readonly dataSource: DataSourceView }>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/activation-requests/${encodeURIComponent(requestId)}/review`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    "Unable to review activation request.",
  );
}

export function disableDataSource(dataSourceId: string): Promise<DataSourceView> {
  return requestJson<DataSourceView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/disable`,
    { method: "POST", body: JSON.stringify({}) },
    "Unable to disable data source.",
  );
}

/* -------------------------------------------------------------------------- */
/* DEMO 07 Data Upload & Quality Validation (`/api/v1/data-sources/:id/uploads`) */
/* -------------------------------------------------------------------------- */

export interface ImportQualityResultView {
  readonly totalRows: number;
  readonly acceptedRows: number;
  readonly rejectedRows: number;
  readonly duplicateKeys: number;
  readonly issues: readonly string[];
}

export interface ImportBatchView {
  readonly id: string;
  readonly sourceId: string;
  readonly fileName: string;
  readonly fileSize: number;
  readonly mimeType: string;
  readonly status: "ACCEPTED" | "REJECTED" | string;
  readonly createdAt: string;
  readonly quality: ImportQualityResultView;
}

export interface UploadDataSourceCsvRequest {
  readonly descriptor: {
    readonly fileName: string;
    readonly size: number;
    readonly mimeType: string;
  };
  readonly content: string;
  readonly qualityContract?: {
    readonly requiredColumns: readonly string[];
    readonly duplicateKeyColumn?: string;
  };
}

export function uploadDataSourceCsv(
  dataSourceId: string,
  payload: UploadDataSourceCsvRequest,
): Promise<ImportBatchView> {
  return requestJson<ImportBatchView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/uploads`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    "Unable to upload CSV and run quality validation.",
  );
}

export function fetchDataSourceUploads(
  dataSourceId: string,
): Promise<ImportBatchView[]> {
  return requestJson<ImportBatchView[]>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/uploads`,
    { method: "GET", cache: "no-store" },
    "Unable to load upload batches.",
  );
}

/* -------------------------------------------------------------------------- */
/* DEMO 08 Semantic Field Mapping & D-05 KPI Ingestion                        */
/* -------------------------------------------------------------------------- */

export interface PhysicalFieldView {
  readonly id: string;
  readonly dataSourceId: string;
  readonly namespaceName: string | null;
  readonly tableName: string | null;
  readonly fieldName: string;
  readonly physicalDataType: string;
  readonly schemaVersion: number;
  readonly discoveredAt: string;
}

export interface SemanticVariableView {
  readonly id: string;
  readonly organizationId: string;
  readonly code: string;
  readonly name: string;
  readonly dataType: string;
  readonly description: string | null;
  readonly status: string;
  readonly createdAt: string;
}

export interface FieldMappingVersionView {
  readonly id: string;
  readonly physicalFieldId: string;
  readonly physicalFieldName: string;
  readonly physicalDataType: string;
  readonly semanticVariableId: string;
  readonly semanticVariableCode: string;
  readonly semanticVariableName: string;
  readonly semanticDataType: string;
  readonly version: number;
  readonly mappingStatus: string;
  readonly transformation: {
    readonly trim?: boolean;
    readonly uppercase?: boolean;
    readonly lowercase?: boolean;
    readonly multiplier?: number;
  } | null;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
}

export interface IngestCsvBatchResultView {
  readonly batchId: string;
  readonly ingestionRunId: string;
  readonly validationRunId: string;
  readonly overallStatus: string;
  readonly mappingVersion: number;
  readonly rowsRead: number;
  readonly valuesEmitted: number;
}

export function fetchPhysicalFields(dataSourceId: string): Promise<PhysicalFieldView[]> {
  return requestJson<PhysicalFieldView[]>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/fields`,
    { method: "GET", cache: "no-store" },
    "Unable to load physical fields.",
  );
}

export function discoverPhysicalFields(
  dataSourceId: string,
  payload: { readonly csvContent?: string; readonly fields?: readonly Record<string, unknown>[] },
): Promise<PhysicalFieldView[]> {
  return requestJson<PhysicalFieldView[]>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/fields/discover`,
    { method: "POST", body: JSON.stringify(payload) },
    "Unable to discover physical fields.",
  );
}

export function fetchSemanticVariables(): Promise<SemanticVariableView[]> {
  return requestJson<SemanticVariableView[]>(
    `/api/${API_VERSION}/data-sources/semantic-variables`,
    { method: "GET", cache: "no-store" },
    "Unable to load semantic variables.",
  );
}

export function createSemanticVariable(payload: {
  readonly code: string;
  readonly name: string;
  readonly dataType: string;
  readonly description?: string;
}): Promise<SemanticVariableView> {
  return requestJson<SemanticVariableView>(
    `/api/${API_VERSION}/data-sources/semantic-variables`,
    { method: "POST", body: JSON.stringify(payload) },
    "Unable to create semantic variable.",
  );
}

export function fetchFieldMappings(dataSourceId: string): Promise<FieldMappingVersionView[]> {
  return requestJson<FieldMappingVersionView[]>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/mappings`,
    { method: "GET", cache: "no-store" },
    "Unable to load field mappings.",
  );
}

export function createFieldMappingDraft(
  dataSourceId: string,
  payload: {
    readonly physicalFieldName: string;
    readonly semanticVariableCode: string;
    readonly transformation?: { readonly multiplier?: number; readonly trim?: boolean };
  },
): Promise<FieldMappingVersionView> {
  return requestJson<FieldMappingVersionView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/mappings`,
    { method: "POST", body: JSON.stringify(payload) },
    "Unable to save draft field mapping.",
  );
}

export function approveFieldMappingVersion(
  dataSourceId: string,
  mappingId: string,
): Promise<FieldMappingVersionView> {
  return requestJson<FieldMappingVersionView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/mappings/${encodeURIComponent(mappingId)}/approve`,
    { method: "POST", body: JSON.stringify({}) },
    "Unable to approve field mapping.",
  );
}

export function ingestCsvForKpi(
  dataSourceId: string,
  payload: { readonly fileName?: string; readonly content: string; readonly timestampColumn?: string },
): Promise<IngestCsvBatchResultView> {
  return requestJson<IngestCsvBatchResultView>(
    `/api/${API_VERSION}/data-sources/${encodeURIComponent(dataSourceId)}/ingest`,
    { method: "POST", body: JSON.stringify(payload) },
    "Unable to ingest CSV batch for KPI evaluation.",
  );
}
