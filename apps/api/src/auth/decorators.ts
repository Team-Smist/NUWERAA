import {
  applyDecorators,
  createParamDecorator,
  CustomDecorator,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import type {
  CustomerRole,
  PermissionCode,
  PlatformRole,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
  SuspendedAllowedReadSurface,
} from "@nuweraa/shared";
import { AuthHttpException } from "./auth.exception";

/**
 * Must match `apps/api/src/health/public.decorator.ts` (`"nuweraa:isPublic"`)
 * and Ring-0 `scripts/verify-security-policy.mjs` (`D-055`).
 */
export const PUBLIC_ROUTE_METADATA_KEY = "nuweraa:isPublic" as const;
export const AUTH_DOMAIN_METADATA_KEY = "nuweraa:authDomain" as const;
export const REQUIRED_PERMISSIONS_METADATA_KEY =
  "nuweraa:requiredPermissions" as const;
export const REQUIRED_CUSTOMER_ROLES_METADATA_KEY =
  "nuweraa:requiredCustomerRoles" as const;
export const REQUIRED_PLATFORM_ROLES_METADATA_KEY =
  "nuweraa:requiredPlatformRoles" as const;
export const SUSPENDED_ALLOWED_SURFACE_METADATA_KEY =
  "nuweraa:suspendedAllowedSurface" as const;
export const ALLOW_INACTIVE_TENANT_LOGOUT_METADATA_KEY =
  "nuweraa:allowInactiveTenantLogout" as const;

export const Public = (): CustomDecorator<string> =>
  SetMetadata(PUBLIC_ROUTE_METADATA_KEY, true);

export const CustomerAuthenticated = (): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PUBLIC_ROUTE_METADATA_KEY, false),
    SetMetadata(AUTH_DOMAIN_METADATA_KEY, "CUSTOMER"),
  );

export const RequireCustomerPermission = (
  ...permissions: PermissionCode[]
): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PUBLIC_ROUTE_METADATA_KEY, false),
    SetMetadata(AUTH_DOMAIN_METADATA_KEY, "CUSTOMER"),
    SetMetadata(REQUIRED_PERMISSIONS_METADATA_KEY, permissions),
  );

export const RequireCustomerRoles = (
  ...roles: CustomerRole[]
): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PUBLIC_ROUTE_METADATA_KEY, false),
    SetMetadata(AUTH_DOMAIN_METADATA_KEY, "CUSTOMER"),
    SetMetadata(REQUIRED_CUSTOMER_ROLES_METADATA_KEY, roles),
  );

export const PlatformAuthenticated = (): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PUBLIC_ROUTE_METADATA_KEY, false),
    SetMetadata(AUTH_DOMAIN_METADATA_KEY, "PLATFORM"),
  );

export const RequirePlatformPermission = (
  ...permissions: PermissionCode[]
): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PUBLIC_ROUTE_METADATA_KEY, false),
    SetMetadata(AUTH_DOMAIN_METADATA_KEY, "PLATFORM"),
    SetMetadata(REQUIRED_PERMISSIONS_METADATA_KEY, permissions),
  );

export const RequirePlatformRoles = (
  ...roles: PlatformRole[]
): MethodDecorator & ClassDecorator =>
  applyDecorators(
    SetMetadata(PUBLIC_ROUTE_METADATA_KEY, false),
    SetMetadata(AUTH_DOMAIN_METADATA_KEY, "PLATFORM"),
    SetMetadata(REQUIRED_PLATFORM_ROLES_METADATA_KEY, roles),
  );

export const AllowWhenTenantSuspended = (
  surface: SuspendedAllowedReadSurface,
): CustomDecorator<string> =>
  SetMetadata(SUSPENDED_ALLOWED_SURFACE_METADATA_KEY, surface);

export const AllowInactiveTenantLogout = (): CustomDecorator<string> =>
  SetMetadata(ALLOW_INACTIVE_TENANT_LOGOUT_METADATA_KEY, true);

export interface AuthenticatedHttpRequest {
  headers?: Record<string, string | string[] | undefined>;
  method?: string;
  url?: string;
  originalUrl?: string;
  nuweraaCustomerActor?: ResolvedCustomerActorContext;
  nuweraaCustomerSessionExpiresAt?: string;
  nuweraaCustomerRawSessionToken?: string;
  nuweraaPlatformActor?: ResolvedPlatformActorContext;
  nuweraaPlatformSessionExpiresAt?: string;
  nuweraaPlatformRawSessionToken?: string;
}

export const CurrentCustomerActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ResolvedCustomerActorContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedHttpRequest>();
    if (!req.nuweraaCustomerActor) {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Customer authentication context is not present on this request.",
      );
    }
    return req.nuweraaCustomerActor;
  },
);

export const CurrentPlatformActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ResolvedPlatformActorContext => {
    const req = ctx.switchToHttp().getRequest<AuthenticatedHttpRequest>();
    if (!req.nuweraaPlatformActor) {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Platform operator authentication context is not present on this request.",
      );
    }
    return req.nuweraaPlatformActor;
  },
);
