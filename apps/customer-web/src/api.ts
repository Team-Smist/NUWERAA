import {
  API_VERSION,
  evaluateReadinessStatus,
  type AiInsightResponseDto,
  type ApiErrorBody,
  type AuthLoginResponseDto,
  type CreateCustomerInvitationRequestDto,
  type CustomerKpiDashboardResponseDto,
  type CustomerLoginRequestDto,
  type CustomerSessionResponseDto,
  type DependencyHealthState,
  type HealthLivenessResponseDto,
  type HealthReadinessChecksDto,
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
