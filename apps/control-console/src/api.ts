import {
  API_VERSION,
  AUDIT_OUTCOMES,
  evaluateReadinessStatus,
  type AccountRecoveryStatusResponseDto,
  type ActorDomain,
  type ApiErrorBody,
  type ApprovePlatformRecoveryRequestDto,
  type AuditOutcome,
  type AuthLoginResponseDto,
  type CreateOperationalIncidentRequestDto,
  type CreatePlatformInvitationRequestDto,
  type DependencyHealthState,
  type ExecuteOperationalIncidentActionRequestDto,
  type HealthLivenessResponseDto,
  type HealthReadinessChecksDto,
  type InitiateAccountRecoveryRequestDto,
  type InvitationCreatedResponseDto,
  type ListPlatformRecoveryCasesResponseDto,
  type LogoutResponseDto,
  type MfaChallengeRequestDto,
  type MfaChallengeResponseDto,
  type MfaEnrollRequestDto,
  type MfaEnrollResponseDto,
  type MfaVerifyEnrollmentRequestDto,
  type MfaVerifyEnrollmentResponseDto,
  type OperationalIncidentAdvisoryResponseDto,
  type OperationalIncidentListResponseDto,
  type OperationalIncidentViewDto,
  type OrganizationContextDto,
  type PlanVersionSummaryDto,
  type PlatformLoginRequestDto,
  type PlatformOperationalActionRequestDto,
  type PlatformOperationalActionResponseDto,
  type PlatformRuntimeOverviewDto,
  type PlatformSessionResponseDto,
  type RedeemAccountRecoveryRequestDto,
  type RedeemInvitationRequestDto,
  type RedeemInvitationResponseDto,
  type ResolvedPlatformActorContext,
  type TenantLifecycleState,
  type TenantSubscriptionEligibilityResponseDto,
  type TenantSummaryDto,
  type TenantSuspensionReason,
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
      message:
        "Unable to reach the NUWERAA API. Verify that the API server is running on port 3000.",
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
  if (
    reasons.length === 0 &&
    typeof payload.reason === "string" &&
    payload.reason.trim().length > 0
  ) {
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
    const livePayload = (await readJsonSafe(
      liveResult.value,
    )) as Partial<HealthLivenessResponseDto> | null;
    if (livePayload && livePayload.status === "ok") {
      apiLive = true;
      liveCheckedAt =
        typeof livePayload.checkedAt === "string" ? livePayload.checkedAt : null;
      liveServiceLabel =
        typeof livePayload.service === "string"
          ? `${livePayload.service} (live)`
          : "Live";
    }
  }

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
  const schedulerState: DependencyDisplayState = isDependencyState(
    rawChecks?.scheduler,
  )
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
    dbState !== "unknown" &&
    workerState !== "unknown" &&
    schedulerState !== "unknown"
      ? evaluateReadinessStatus({
          database: dbState,
          worker: workerState,
          scheduler: schedulerState,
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
/* Platform Operator Authentication (`/api/v1/auth/platform/*`)               */
/* -------------------------------------------------------------------------- */

export type PlatformActorView = ResolvedPlatformActorContext & {
  readonly fullName?: string;
};

export interface PlatformSessionView {
  readonly authenticated: true;
  readonly actor: PlatformActorView;
  readonly sessionExpiresAt: string;
}

export type PlatformSessionProbeResult =
  | {
      readonly status: "authenticated";
      readonly session: PlatformSessionView;
    }
  | {
      readonly status: "unauthenticated";
      readonly error: ParsedApiError | null;
    }
  | {
      readonly status: "unreachable";
      readonly error: ParsedApiError;
    };

export async function probePlatformSession(): Promise<PlatformSessionProbeResult> {
  let response: Response;
  try {
    response = await fetch(apiUrl(`/api/${API_VERSION}/auth/platform/session`), {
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
        message: "Unable to verify operator session because the API server is unreachable.",
      },
    };
  }

  if (response.ok) {
    const data = (await readJsonSafe(response)) as PlatformSessionResponseDto | null;
    if (data && data.authenticated === true && isRecord(data.actor)) {
      return {
        status: "authenticated",
        session: data as PlatformSessionView,
      };
    }
    return {
      status: "unauthenticated",
      error: {
        status: response.status,
        code: "INVALID_SESSION_RESPONSE",
        message: "Platform session endpoint returned an unexpected payload.",
      },
    };
  }

  const parsedError = await parseApiError(
    response,
    "Platform operator authentication is required.",
  );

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

export function loginPlatform(
  dto: PlatformLoginRequestDto,
): Promise<AuthLoginResponseDto> {
  return requestJson<AuthLoginResponseDto>(
    `/api/${API_VERSION}/auth/platform/login`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Platform operator sign-in failed.",
  );
}

export function enrollPlatformMfa(
  dto: MfaEnrollRequestDto,
): Promise<MfaEnrollResponseDto> {
  return requestJson<MfaEnrollResponseDto>(
    `/api/${API_VERSION}/auth/platform/mfa/enroll`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to start platform TOTP MFA enrollment.",
  );
}

export function verifyPlatformMfa(
  dto: MfaVerifyEnrollmentRequestDto,
): Promise<MfaVerifyEnrollmentResponseDto> {
  return requestJson<MfaVerifyEnrollmentResponseDto>(
    `/api/${API_VERSION}/auth/platform/mfa/verify`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Platform MFA verification failed.",
  );
}

export function challengePlatformMfa(
  dto: MfaChallengeRequestDto,
): Promise<MfaChallengeResponseDto> {
  return requestJson<MfaChallengeResponseDto>(
    `/api/${API_VERSION}/auth/platform/mfa/challenge`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Platform MFA challenge failed.",
  );
}

export function logoutPlatform(): Promise<LogoutResponseDto> {
  return requestJson<LogoutResponseDto>(
    `/api/${API_VERSION}/auth/platform/logout`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
    "Platform sign-out failed.",
  );
}

export function createPlatformInvitation(
  dto: CreatePlatformInvitationRequestDto,
): Promise<InvitationCreatedResponseDto> {
  return requestJson<InvitationCreatedResponseDto>(
    `/api/${API_VERSION}/auth/platform/invitations`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to create platform operator invitation.",
  );
}

export function redeemPlatformInvitation(
  dto: RedeemInvitationRequestDto,
): Promise<RedeemInvitationResponseDto> {
  return requestJson<RedeemInvitationResponseDto>(
    `/api/${API_VERSION}/auth/platform/invitations/redeem`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to redeem platform operator invitation.",
  );
}

export function initiatePlatformRecovery(
  dto: InitiateAccountRecoveryRequestDto,
): Promise<AccountRecoveryStatusResponseDto> {
  return requestJson<AccountRecoveryStatusResponseDto>(
    `/api/${API_VERSION}/auth/platform/recovery/initiate`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to submit platform recovery request.",
  );
}

export function listPlatformRecoveryCases(): Promise<ListPlatformRecoveryCasesResponseDto> {
  return requestJson<ListPlatformRecoveryCasesResponseDto>(
    `/api/${API_VERSION}/auth/platform/recovery/cases`,
    { method: "GET", cache: "no-store" },
    "Unable to load pending platform recovery requests.",
  );
}

export function approvePlatformRecovery(
  dto: ApprovePlatformRecoveryRequestDto,
): Promise<AccountRecoveryStatusResponseDto> {
  return requestJson<AccountRecoveryStatusResponseDto>(
    `/api/${API_VERSION}/auth/platform/recovery/approve`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to approve platform recovery request.",
  );
}

export function redeemPlatformRecovery(
  dto: RedeemAccountRecoveryRequestDto,
): Promise<AuthLoginResponseDto> {
  return requestJson<AuthLoginResponseDto>(
    `/api/${API_VERSION}/auth/platform/recovery/redeem`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to redeem platform recovery token.",
  );
}

export function isSessionInvalidationErrorCode(code: string): boolean {
  return (
    code === "SESSION_EXPIRED" ||
    code === "SESSION_REVOKED" ||
    code === "AUTH_REQUIRED"
  );
}

/* -------------------------------------------------------------------------- */
/* Platform Operations Runtime & Allowlisted Actions (`/api/v1/platform/operations`) */
/* -------------------------------------------------------------------------- */

export function fetchPlatformRuntimeOverview(): Promise<PlatformRuntimeOverviewDto> {
  return requestJson<PlatformRuntimeOverviewDto>(
    `/api/${API_VERSION}/platform/operations/runtime`,
    {
      method: "GET",
      cache: "no-store",
    },
    "Unable to load platform worker, scheduler, and AI status.",
  );
}

export function executePlatformOperationalAction(
  dto: PlatformOperationalActionRequestDto,
): Promise<PlatformOperationalActionResponseDto> {
  return requestJson<PlatformOperationalActionResponseDto>(
    `/api/${API_VERSION}/platform/operations/actions`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to execute allowlisted operational action.",
  );
}

/* -------------------------------------------------------------------------- */
/* Platform Tenancy & Billing Eligibility (`/api/v1/platform/tenants|plans`)  */
/* -------------------------------------------------------------------------- */

export interface CreateAndProvisionTenantDto {
  readonly tenantCode: string;
  readonly contactEmail: string;
  readonly organizationName: string;
  readonly timezone?: string;
  readonly industry?: string;
  readonly initialSuperAdminEmail?: string;
  readonly correlationId?: string;
}

export interface ProvisionedTenantResultDto {
  readonly tenant: TenantSummaryDto;
  readonly organization: OrganizationContextDto;
  readonly provisioningAttempt: {
    readonly id: string;
    readonly attemptNo: number;
    readonly state: string;
    readonly startedAt: string;
    readonly completedAt: string | null;
  } | null;
  readonly initialSuperAdminInvitation?: {
    readonly invitationId: string;
    readonly email: string;
    readonly role: string;
    readonly expiresAt: string;
  };
  readonly invitationDeliveryStatus:
    | "NOT_REQUESTED"
    | "DISPATCHED_DEV_OUTBOX"
    | "DELIVERY_UNAVAILABLE_PENDING_OUTBOX_ADAPTER";
}

export interface TransitionTenantLifecycleDto {
  readonly targetState: TenantLifecycleState;
  readonly suspensionReason?: TenantSuspensionReason;
  readonly reason: string;
  readonly correlationId?: string;
}

export interface RequestTenantDeletionDto {
  readonly reason: string;
  readonly correlationId?: string;
}

export interface TenantDeletionRequestDto {
  readonly id: string;
  readonly tenantId: string;
  readonly requestedByOperatorId: string;
  readonly status: string;
  readonly executionGate: string;
  readonly reason: string;
  readonly requestedAt: string;
}

export function listPlatformTenants(): Promise<TenantSummaryDto[]> {
  return requestJson<TenantSummaryDto[]>(
    `/api/${API_VERSION}/platform/tenants`,
    { method: "GET", cache: "no-store" },
    "Unable to load platform tenants.",
  );
}

export function createAndProvisionTenant(
  dto: CreateAndProvisionTenantDto,
): Promise<ProvisionedTenantResultDto> {
  return requestJson<ProvisionedTenantResultDto>(
    `/api/${API_VERSION}/platform/tenants`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to create and provision tenant.",
  );
}

export function transitionPlatformTenantLifecycle(
  tenantId: string,
  dto: TransitionTenantLifecycleDto,
): Promise<TenantSummaryDto> {
  return requestJson<TenantSummaryDto>(
    `/api/${API_VERSION}/platform/tenants/${encodeURIComponent(tenantId)}/lifecycle`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
    "Unable to update tenant lifecycle state.",
  );
}

export function requestPlatformTenantDeletion(
  tenantId: string,
  dto: RequestTenantDeletionDto,
): Promise<TenantDeletionRequestDto> {
  return requestJson<TenantDeletionRequestDto>(
    `/api/${API_VERSION}/platform/tenants/${encodeURIComponent(tenantId)}/deletion-requests`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to submit tenant deletion request.",
  );
}

export function listPlatformPlans(): Promise<PlanVersionSummaryDto[]> {
  return requestJson<PlanVersionSummaryDto[]>(
    `/api/${API_VERSION}/platform/plans`,
    { method: "GET", cache: "no-store" },
    "Unable to load configured commercial plans.",
  );
}

export function getTenantSubscriptionEligibility(
  tenantId: string,
): Promise<TenantSubscriptionEligibilityResponseDto> {
  return requestJson<TenantSubscriptionEligibilityResponseDto>(
    `/api/${API_VERSION}/platform/tenants/${encodeURIComponent(tenantId)}/subscription-eligibility`,
    { method: "GET", cache: "no-store" },
    "Unable to load tenant subscription eligibility.",
  );
}

/* -------------------------------------------------------------------------- */
/* Demo 14 Operational Incidents & Advisory Triage                            */
/* -------------------------------------------------------------------------- */

export function fetchPlatformIncidents(): Promise<OperationalIncidentListResponseDto> {
  return requestJson<OperationalIncidentListResponseDto>(
    `/api/${API_VERSION}/platform/operations/incidents`,
    {
      method: "GET",
      cache: "no-store",
    },
    "Unable to load persisted operational incidents.",
  );
}

export function createPlatformIncident(
  dto: CreateOperationalIncidentRequestDto,
): Promise<OperationalIncidentViewDto> {
  return requestJson<OperationalIncidentViewDto>(
    `/api/${API_VERSION}/platform/operations/incidents`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to create operational incident.",
  );
}

export function executeOperationalIncidentAction(
  incidentId: string,
  dto: ExecuteOperationalIncidentActionRequestDto,
): Promise<OperationalIncidentViewDto> {
  return requestJson<OperationalIncidentViewDto>(
    `/api/${API_VERSION}/platform/operations/incidents/${encodeURIComponent(incidentId)}/actions`,
    {
      method: "POST",
      body: JSON.stringify(dto),
    },
    "Unable to update operational incident.",
  );
}

export function generateOperationalIncidentAdvisory(
  incidentId: string,
): Promise<OperationalIncidentAdvisoryResponseDto> {
  return requestJson<OperationalIncidentAdvisoryResponseDto>(
    `/api/${API_VERSION}/platform/operations/incidents/${encodeURIComponent(incidentId)}/advisory`,
    {
      method: "POST",
    },
    "Unable to generate advisory incident triage.",
  );
}

/* -------------------------------------------------------------------------- */
/* Demo 13 Platform Audit Oversight (`GET /api/v1/platform/audit-events`)     */
/* -------------------------------------------------------------------------- */

export const PLATFORM_AUDIT_ACTOR_DOMAINS = [
  "PLATFORM",
  "CUSTOMER",
  "SYSTEM",
] as const satisfies readonly ActorDomain[];

export const PLATFORM_AUDIT_OUTCOMES = AUDIT_OUTCOMES;

export interface PlatformAuditEventQuery {
  readonly tenantId?: string;
  readonly actorDomain?: ActorDomain;
  readonly action?: string;
  readonly resourceType?: string;
  readonly outcome?: AuditOutcome;
  readonly from?: string;
  readonly to?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface PlatformAuditEventItemDto {
  readonly id: string;
  readonly tenantId: string | null;
  readonly organizationId: string | null;
  readonly actorDomain: ActorDomain;
  readonly actorUserId: string | null;
  readonly actorPlatformOperatorId: string | null;
  readonly systemActorKey: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string | null;
  readonly outcome: AuditOutcome;
  readonly reason: string | null;
  readonly correlationId: string;
  readonly metadata: Readonly<Record<string, unknown>> | null;
  readonly occurredAt: string;
}

export interface PlatformAuditEventListResponseDto {
  readonly items: readonly PlatformAuditEventItemDto[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export function buildPlatformAuditEventsPath(
  query: PlatformAuditEventQuery = {},
): string {
  const params = new URLSearchParams();

  if (typeof query.tenantId === "string" && query.tenantId.trim().length > 0) {
    params.set("tenantId", query.tenantId.trim());
  }
  if (query.actorDomain) {
    params.set("actorDomain", query.actorDomain);
  }
  if (typeof query.action === "string" && query.action.trim().length > 0) {
    params.set("action", query.action.trim().slice(0, 120));
  }
  if (
    typeof query.resourceType === "string" &&
    query.resourceType.trim().length > 0
  ) {
    params.set("resourceType", query.resourceType.trim().slice(0, 80));
  }
  if (query.outcome) {
    params.set("outcome", query.outcome);
  }
  if (typeof query.from === "string" && query.from.trim().length > 0) {
    params.set("from", query.from.trim());
  }
  if (typeof query.to === "string" && query.to.trim().length > 0) {
    params.set("to", query.to.trim());
  }
  if (
    typeof query.page === "number" &&
    Number.isFinite(query.page) &&
    query.page >= 1
  ) {
    params.set("page", String(Math.floor(query.page)));
  }
  if (
    typeof query.pageSize === "number" &&
    Number.isFinite(query.pageSize) &&
    query.pageSize >= 1
  ) {
    params.set(
      "pageSize",
      String(Math.min(100, Math.max(1, Math.floor(query.pageSize)))),
    );
  }

  const qs = params.toString();
  const basePath = `/api/${API_VERSION}/platform/audit-events`;
  return qs ? `${basePath}?${qs}` : basePath;
}

export function fetchPlatformAuditEvents(
  query: PlatformAuditEventQuery = {},
): Promise<PlatformAuditEventListResponseDto> {
  return requestJson<PlatformAuditEventListResponseDto>(
    buildPlatformAuditEventsPath(query),
    {
      method: "GET",
      cache: "no-store",
    },
    "Unable to load platform audit events.",
  );
}
