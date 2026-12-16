import { HttpException, HttpStatus } from "@nestjs/common";
import type { ApiErrorResponse, AuthErrorCode } from "@nuweraa/shared";
import { randomUUID } from "node:crypto";

export const NIL_UUID = "00000000-0000-0000-0000-000000000000" as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function resolveCorrelationUuid(candidate?: unknown): string {
  if (isValidUuid(candidate)) {
    return candidate.trim().toLowerCase();
  }
  return randomUUID();
}

export function resolveResourceUuid(candidate?: unknown): string {
  if (isValidUuid(candidate)) {
    return candidate.trim().toLowerCase();
  }
  return NIL_UUID;
}

const DEFAULT_STATUS_BY_AUTH_CODE: Readonly<Record<AuthErrorCode, number>> = {
  BOOTSTRAP_TOKEN_INVALID: HttpStatus.BAD_REQUEST,
  INVITATION_INVALID_OR_EXPIRED: HttpStatus.BAD_REQUEST,
  RECOVERY_EXPIRED_OR_USED: HttpStatus.BAD_REQUEST,
  AUTH_REQUIRED: HttpStatus.UNAUTHORIZED,
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  MFA_CODE_INVALID: HttpStatus.UNAUTHORIZED,
  SESSION_EXPIRED: HttpStatus.UNAUTHORIZED,
  SESSION_REVOKED: HttpStatus.UNAUTHORIZED,
  IDENTITY_DOMAIN_MISMATCH: HttpStatus.FORBIDDEN,
  MFA_ENROLLMENT_REQUIRED: HttpStatus.FORBIDDEN,
  MFA_CHALLENGE_REQUIRED: HttpStatus.FORBIDDEN,
  INVITATION_ROLE_CEILING_EXCEEDED: HttpStatus.FORBIDDEN,
  RECOVERY_APPROVAL_REQUIRED: HttpStatus.FORBIDDEN,
  TENANT_SUSPENDED_READ_ONLY: HttpStatus.FORBIDDEN,
  TENANT_DEACTIVATED: HttpStatus.FORBIDDEN,
  PERMISSION_DENIED: HttpStatus.FORBIDDEN,
  SCOPE_DENIED: HttpStatus.FORBIDDEN,
  BOOTSTRAP_ALREADY_COMPLETED: HttpStatus.CONFLICT,
  ACCOUNT_LOCKED: 423,
  ACCOUNT_DEACTIVATED: 423,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
};

export interface AuthErrorOptions {
  readonly status?: number;
  readonly traceId?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export class AuthHttpException extends HttpException {
  public readonly errorCode: AuthErrorCode | string;

  constructor(
    code: AuthErrorCode | string,
    message: string,
    options: AuthErrorOptions = {},
  ) {
    const status =
      options.status ??
      DEFAULT_STATUS_BY_AUTH_CODE[code as AuthErrorCode] ??
      HttpStatus.BAD_REQUEST;

    const payload: ApiErrorResponse = {
      error: {
        code,
        message,
        ...(options.traceId ? { traceId: options.traceId } : {}),
        ...(options.details ? { details: options.details } : {}),
      },
    };

    super(payload, status);
    this.errorCode = code;
  }
}
