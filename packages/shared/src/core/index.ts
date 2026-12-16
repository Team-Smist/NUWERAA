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
