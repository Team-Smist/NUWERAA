/**
 * Core API envelope, error, and pagination contracts (`@nuweraa/shared`).
 */
export const API_VERSION = "v1" as const;
export type ApiVersion = typeof API_VERSION;

export interface ApiErrorBody {
  readonly code: string;
  readonly message: string;
  readonly traceId?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface ApiErrorResponse {
  readonly error: ApiErrorBody;
}

export interface PageRequest {
  readonly page: number;
  readonly pageSize: number;
}

export interface PageResponse<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalItems: number;
  readonly totalPages: number;
  readonly hasNextPage: boolean;
}

export const DEFAULT_PAGE_SIZE = 25 as const;
export const MAX_PAGE_SIZE = 100 as const;

export function normalizePageRequest(
  input?: Partial<PageRequest>,
  maxPageSize: number = MAX_PAGE_SIZE,
): PageRequest {
  const safeMax = Number.isInteger(maxPageSize) && maxPageSize > 0 ? maxPageSize : MAX_PAGE_SIZE;
  const rawPage = input?.page;
  const rawPageSize = input?.pageSize;
  const page = typeof rawPage === "number" && Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const requestedSize =
    typeof rawPageSize === "number" && Number.isInteger(rawPageSize) && rawPageSize >= 1
      ? rawPageSize
      : DEFAULT_PAGE_SIZE;
  return {
    page,
    pageSize: Math.min(requestedSize, safeMax),
  };
}

export function createPageResponse<T>(
  items: readonly T[],
  totalItems: number,
  pageRequest: PageRequest,
): PageResponse<T> {
  const normalized = normalizePageRequest(pageRequest);
  const safeTotal = Number.isInteger(totalItems) && totalItems >= 0 ? totalItems : 0;
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / normalized.pageSize);
  return {
    items,
    page: normalized.page,
    pageSize: normalized.pageSize,
    totalItems: safeTotal,
    totalPages,
    hasNextPage: normalized.page < totalPages,
  };
}

/**
 * Deterministic UUIDs for the Member 01 shared D-051 Retail & Supermarket
 * disposable-PostgreSQL demonstration fixture (`prisma/seeds/retail-d051-fixture.mjs`).
 */
export const RETAIL_D051_FIXTURE_IDS = {
  planId: "d0510000-0000-4000-8000-000000000001",
  planVersionId: "d0510000-0000-4000-8000-000000000002",
  tenantId: "d0510000-0000-4000-8000-000000000010",
  organizationId: "d0510000-0000-4000-8000-000000000020",
  subscriptionId: "d0510000-0000-4000-8000-000000000030",
  ouHqId: "d0510000-0000-4000-8000-000000000101",
  ouColomboId: "d0510000-0000-4000-8000-000000000102",
  ouKandyId: "d0510000-0000-4000-8000-000000000103",
  teamPosSalesId: "d0510000-0000-4000-8000-000000000201",
  teamFreshProduceId: "d0510000-0000-4000-8000-000000000202",
  userSuperAdminId: "d0510000-0000-4000-8000-000000000301",
  userAdminColomboId: "d0510000-0000-4000-8000-000000000302",
  userTeamLeaderPosId: "d0510000-0000-4000-8000-000000000303",
  userMemberPosId: "d0510000-0000-4000-8000-000000000304",
  roleSuperAdminId: "d0510000-0000-4000-8000-000000000401",
  roleAdminColomboId: "d0510000-0000-4000-8000-000000000402",
  roleTeamLeaderPosId: "d0510000-0000-4000-8000-000000000403",
  roleMemberPosId: "d0510000-0000-4000-8000-000000000404",
  roleScopeAdminColomboId: "d0510000-0000-4000-8000-000000000501",
  teamLeaderAssignmentId: "d0510000-0000-4000-8000-000000000601",
  teamMembershipId: "d0510000-0000-4000-8000-000000000701",
  auditEventId: "d0510000-0000-4000-8000-000000000801",
  correlationId: "d0510000-0000-4000-8000-000000000901",
} as const;
