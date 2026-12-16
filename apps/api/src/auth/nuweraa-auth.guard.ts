import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  CUSTOMER_SESSION_COOKIE_NAME,
  CustomerRole,
  isAllowedWhenTenantSuspended,
  PermissionCode,
  PLATFORM_SESSION_COOKIE_NAME,
  PlatformRole,
  SuspendedAllowedReadSurface,
} from "@nuweraa/shared";
import { ActorContextService } from "./actor-context.service";
import { AuthAuditService } from "./auth-audit.service";
import {
  AuthHttpException,
  NIL_UUID,
  resolveCorrelationUuid,
} from "./auth.exception";
import {
  extractBearerToken,
  inspectOpaqueTokenDomain,
  inspectPreMfaTokenDomain,
  parseCookieHeader,
  verifyPreMfaChallengeToken,
} from "./crypto.util";
import {
  ALLOW_INACTIVE_TENANT_LOGOUT_METADATA_KEY,
  AUTH_DOMAIN_METADATA_KEY,
  AuthenticatedHttpRequest,
  PUBLIC_ROUTE_METADATA_KEY,
  REQUIRED_CUSTOMER_ROLES_METADATA_KEY,
  REQUIRED_PERMISSIONS_METADATA_KEY,
  REQUIRED_PLATFORM_ROLES_METADATA_KEY,
  SUSPENDED_ALLOWED_SURFACE_METADATA_KEY,
} from "./decorators";

@Injectable()
export class NuweraaGlobalAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly actorContext: ActorContextService,
    private readonly audit: AuthAuditService,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];

    const isPublic = this.reflector.getAllAndOverride<boolean>(
      PUBLIC_ROUTE_METADATA_KEY,
      targets,
    );
    if (isPublic === true) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedHttpRequest>();
    const traceId = resolveCorrelationUuid(
      this.readHeader(req, "x-correlation-id"),
    );
    const routeLabel = `${(req.method ?? "GET").toUpperCase()} ${req.originalUrl ?? req.url ?? "/"}`;

    const requiredDomain = this.reflector.getAllAndOverride<
      "CUSTOMER" | "PLATFORM" | undefined
    >(AUTH_DOMAIN_METADATA_KEY, targets);

    // Default-Deny (D-055): Any route lacking @Public() and lacking an explicit domain policy is blocked.
    if (requiredDomain !== "CUSTOMER" && requiredDomain !== "PLATFORM") {
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.guard.default_deny",
        action: "auth.guard.unannotated_route_denied",
        resourceType: "HttpRoute",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "DEFAULT_DENY_MISSING_ROUTE_POLICY",
        correlationId: traceId,
        metadata: { route: routeLabel },
      });
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Access denied: endpoint lacks an explicit authorization policy.",
        { traceId },
      );
    }

    if (requiredDomain === "CUSTOMER") {
      return this.authorizeCustomerRequest(context, req, targets, traceId, routeLabel);
    }
    return this.authorizePlatformRequest(context, req, targets, traceId, routeLabel);
  }

  private readHeader(
    req: AuthenticatedHttpRequest,
    name: string,
  ): string | undefined {
    const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
    return Array.isArray(raw) ? raw[0] : raw;
  }

  private async authorizeCustomerRequest(
    _context: ExecutionContext,
    req: AuthenticatedHttpRequest,
    targets: Function[],
    traceId: string,
    routeLabel: string,
  ): Promise<boolean> {
    const cookies = parseCookieHeader(req.headers?.cookie);
    const bearer = extractBearerToken(req.headers?.authorization);
    const custCookie = cookies[CUSTOMER_SESSION_COOKIE_NAME];
    const platCookie = cookies[PLATFORM_SESSION_COOKIE_NAME];

    // 1. Check cross-domain token confusion before resolving session
    if (bearer) {
      if (inspectOpaqueTokenDomain(bearer) === "PLATFORM") {
        await this.recordCrossDomainDenialFromPlatformToken(
          bearer,
          traceId,
          routeLabel,
        );
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Platform operator token cannot access customer endpoints.",
          { traceId },
        );
      }
      if (inspectPreMfaTokenDomain(bearer) === "CUSTOMER") {
        await this.rejectPreMfaTokenOnProtectedRoute(
          bearer,
          "CUSTOMER",
          traceId,
          routeLabel,
        );
      }
    } else if (custCookie) {
      if (inspectOpaqueTokenDomain(custCookie) === "PLATFORM") {
        await this.recordCrossDomainDenialFromPlatformToken(
          custCookie,
          traceId,
          routeLabel,
        );
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Platform operator token cannot access customer endpoints.",
          { traceId },
        );
      }
      if (inspectPreMfaTokenDomain(custCookie) === "CUSTOMER") {
        await this.rejectPreMfaTokenOnProtectedRoute(
          custCookie,
          "CUSTOMER",
          traceId,
          routeLabel,
        );
      }
    } else if (platCookie) {
      await this.recordCrossDomainDenialFromPlatformToken(
        platCookie,
        traceId,
        routeLabel,
      );
      throw new AuthHttpException(
        "IDENTITY_DOMAIN_MISMATCH",
        "Platform operator session cookie cannot access customer endpoints.",
        { traceId },
      );
    }

    const candidateToken = bearer ?? custCookie;
    if (!candidateToken) {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Customer authentication is required.",
        { traceId },
      );
    }

    let resolved;
    try {
      resolved = await this.actorContext.resolveCustomerSession(
        candidateToken,
        { traceId },
      );
    } catch (err) {
      if (
        err instanceof AuthHttpException &&
        err.errorCode === "IDENTITY_DOMAIN_MISMATCH"
      ) {
        await this.recordCrossDomainDenialFromPlatformToken(
          candidateToken,
          traceId,
          routeLabel,
        );
      }
      throw err;
    }

    const { actor, sessionExpiresAt } = resolved;
    const allowInactiveLogout =
      this.reflector.getAllAndOverride<boolean>(
        ALLOW_INACTIVE_TENANT_LOGOUT_METADATA_KEY,
        targets,
      ) === true;

    // 2. Enforce Tenant Lifecycle Gate (D-033 & D-042)
    if (!allowInactiveLogout) {
      if (actor.tenantLifecycleState === "DEACTIVATED") {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.access_denied",
          resourceType: "Tenant",
          resourceId: actor.tenantId,
          outcome: "DENIED",
          reason: "TENANT_DEACTIVATED",
          correlationId: traceId,
          metadata: { route: routeLabel },
        });
        throw new AuthHttpException(
          "TENANT_DEACTIVATED",
          "Tenant is deactivated; customer operational access is closed (D-042).",
          { traceId },
        );
      }

      if (
        actor.tenantLifecycleState === "PENDING" ||
        actor.tenantLifecycleState === "PROVISIONING"
      ) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.access_denied",
          resourceType: "Tenant",
          resourceId: actor.tenantId,
          outcome: "DENIED",
          reason: `TENANT_${actor.tenantLifecycleState}`,
          correlationId: traceId,
          metadata: { route: routeLabel },
        });
        throw new AuthHttpException(
          "PERMISSION_DENIED",
          `Tenant is currently ${actor.tenantLifecycleState}; operational access is not yet active.`,
          { traceId },
        );
      }
    }

    const requiredPermissions =
      this.reflector.getAllAndOverride<readonly PermissionCode[] | undefined>(
        REQUIRED_PERMISSIONS_METADATA_KEY,
        targets,
      ) ?? [];

    const requiredRoles =
      this.reflector.getAllAndOverride<readonly CustomerRole[] | undefined>(
        REQUIRED_CUSTOMER_ROLES_METADATA_KEY,
        targets,
      ) ?? [];

    // D-033 SUSPENDED Read-Only Enforcement
    if (!allowInactiveLogout && actor.tenantLifecycleState === "SUSPENDED") {
      const method = (req.method ?? "GET").toUpperCase();
      const isReadMethod = method === "GET" || method === "HEAD";
      const hasNonViewPermission = requiredPermissions.some(
        (perm) => perm !== "VIEW",
      );
      const suspendedSurface =
        this.reflector.getAllAndOverride<
          SuspendedAllowedReadSurface | undefined
        >(SUSPENDED_ALLOWED_SURFACE_METADATA_KEY, targets);

      const blockedWhileSuspended =
        !isReadMethod ||
        hasNonViewPermission ||
        (requiredPermissions.length > 0 &&
          (!suspendedSurface || !isAllowedWhenTenantSuspended(suspendedSurface)));

      if (blockedWhileSuspended) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.suspended_blocked",
          resourceType: "Tenant",
          resourceId: actor.tenantId,
          outcome: "DENIED",
          reason: "TENANT_SUSPENDED_READ_ONLY_D033",
          correlationId: traceId,
          metadata: {
            route: routeLabel,
            requiredPermissions,
          },
        });
        throw new AuthHttpException(
          "TENANT_SUSPENDED_READ_ONLY",
          "Tenant is suspended; mutations, invitations, exports, uploads, raw records, and AI calls are blocked (D-033).",
          { traceId },
        );
      }
    }

    // 3. Enforce Customer Role & Permission Checks (R+S+P default deny)
    if (requiredRoles.length > 0 && !requiredRoles.includes(actor.role)) {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "auth.customer.role_denied",
        resourceType: "HttpRoute",
        resourceId: actor.actorId,
        outcome: "DENIED",
        reason: "ROLE_NOT_PERMITTED",
        correlationId: traceId,
        metadata: {
          route: routeLabel,
          actorRole: actor.role,
          requiredRoles,
        },
      });
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer role is not authorized for this operation.",
        { traceId },
      );
    }

    const grantedSet = new Set(actor.permissionCodes);
    for (const requiredPerm of requiredPermissions) {
      if (!grantedSet.has(requiredPerm)) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.permission_denied",
          resourceType: "HttpRoute",
          resourceId: actor.actorId,
          outcome: "DENIED",
          reason: `MISSING_PERMISSION_${requiredPerm}`,
          correlationId: traceId,
          metadata: {
            route: routeLabel,
            actorRole: actor.role,
            missingPermission: requiredPerm,
          },
        });
        throw new AuthHttpException(
          "PERMISSION_DENIED",
          `Customer actor lacks required permission: ${requiredPerm}.`,
          { traceId },
        );
      }
    }

    req.nuweraaCustomerActor = actor;
    req.nuweraaCustomerSessionExpiresAt = sessionExpiresAt;
    req.nuweraaCustomerRawSessionToken = candidateToken;
    return true;
  }

  private async authorizePlatformRequest(
    _context: ExecutionContext,
    req: AuthenticatedHttpRequest,
    targets: Function[],
    traceId: string,
    routeLabel: string,
  ): Promise<boolean> {
    const cookies = parseCookieHeader(req.headers?.cookie);
    const bearer = extractBearerToken(req.headers?.authorization);
    const custCookie = cookies[CUSTOMER_SESSION_COOKIE_NAME];
    const platCookie = cookies[PLATFORM_SESSION_COOKIE_NAME];

    // 1. Check cross-domain token confusion before resolving session
    if (bearer) {
      if (inspectOpaqueTokenDomain(bearer) === "CUSTOMER") {
        await this.recordCrossDomainDenialFromCustomerToken(
          bearer,
          traceId,
          routeLabel,
        );
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Customer token cannot access platform operator endpoints.",
          { traceId },
        );
      }
      if (inspectPreMfaTokenDomain(bearer) === "PLATFORM") {
        await this.rejectPreMfaTokenOnProtectedRoute(
          bearer,
          "PLATFORM",
          traceId,
          routeLabel,
        );
      }
    } else if (platCookie) {
      if (inspectOpaqueTokenDomain(platCookie) === "CUSTOMER") {
        await this.recordCrossDomainDenialFromCustomerToken(
          platCookie,
          traceId,
          routeLabel,
        );
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Customer token cannot access platform operator endpoints.",
          { traceId },
        );
      }
      if (inspectPreMfaTokenDomain(platCookie) === "PLATFORM") {
        await this.rejectPreMfaTokenOnProtectedRoute(
          platCookie,
          "PLATFORM",
          traceId,
          routeLabel,
        );
      }
    } else if (custCookie) {
      await this.recordCrossDomainDenialFromCustomerToken(
        custCookie,
        traceId,
        routeLabel,
      );
      throw new AuthHttpException(
        "IDENTITY_DOMAIN_MISMATCH",
        "Customer session cookie cannot access platform operator endpoints.",
        { traceId },
      );
    }

    const candidateToken = bearer ?? platCookie;
    if (!candidateToken) {
      throw new AuthHttpException(
        "AUTH_REQUIRED",
        "Platform operator authentication is required.",
        { traceId },
      );
    }

    let resolved;
    try {
      resolved = await this.actorContext.resolvePlatformSession(
        candidateToken,
        { traceId },
      );
    } catch (err) {
      if (
        err instanceof AuthHttpException &&
        err.errorCode === "IDENTITY_DOMAIN_MISMATCH"
      ) {
        await this.recordCrossDomainDenialFromCustomerToken(
          candidateToken,
          traceId,
          routeLabel,
        );
      }
      throw err;
    }

    const { actor, sessionExpiresAt } = resolved;

    const requiredPermissions =
      this.reflector.getAllAndOverride<readonly PermissionCode[] | undefined>(
        REQUIRED_PERMISSIONS_METADATA_KEY,
        targets,
      ) ?? [];

    const requiredRoles =
      this.reflector.getAllAndOverride<readonly PlatformRole[] | undefined>(
        REQUIRED_PLATFORM_ROLES_METADATA_KEY,
        targets,
      ) ?? [];

    if (requiredRoles.length > 0 && !requiredRoles.includes(actor.role)) {
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: actor.actorId,
        action: "auth.platform.role_denied",
        resourceType: "HttpRoute",
        resourceId: actor.actorId,
        outcome: "DENIED",
        reason: "PLATFORM_ROLE_NOT_PERMITTED",
        correlationId: traceId,
        metadata: {
          route: routeLabel,
          actorRole: actor.role,
          requiredRoles,
        },
      });
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Platform operator role is not authorized for this operation (D-034).",
        { traceId },
      );
    }

    const grantedSet = new Set(actor.permissionCodes);
    for (const requiredPerm of requiredPermissions) {
      if (!grantedSet.has(requiredPerm)) {
        await this.audit.record({
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: actor.actorId,
          action: "auth.platform.permission_denied",
          resourceType: "HttpRoute",
          resourceId: actor.actorId,
          outcome: "DENIED",
          reason: `MISSING_PERMISSION_${requiredPerm}`,
          correlationId: traceId,
          metadata: {
            route: routeLabel,
            actorRole: actor.role,
            missingPermission: requiredPerm,
          },
        });
        throw new AuthHttpException(
          "PERMISSION_DENIED",
          `Platform operator lacks required permission: ${requiredPerm}.`,
          { traceId },
        );
      }
    }

    req.nuweraaPlatformActor = actor;
    req.nuweraaPlatformSessionExpiresAt = sessionExpiresAt;
    req.nuweraaPlatformRawSessionToken = candidateToken;
    return true;
  }

  private async rejectPreMfaTokenOnProtectedRoute(
    rawPreMfaToken: string,
    domain: "CUSTOMER" | "PLATFORM",
    traceId: string,
    routeLabel: string,
  ): Promise<never> {
    let errorCode: "MFA_ENROLLMENT_REQUIRED" | "MFA_CHALLENGE_REQUIRED" =
      "MFA_CHALLENGE_REQUIRED";
    let actorId: string = NIL_UUID;

    try {
      const claims = verifyPreMfaChallengeToken(rawPreMfaToken, domain, undefined, {
        traceId,
      });
      actorId = claims.actorId;
      errorCode =
        claims.purpose === "MFA_ENROLL"
          ? "MFA_ENROLLMENT_REQUIRED"
          : "MFA_CHALLENGE_REQUIRED";
    } catch (err) {
      if (
        err instanceof AuthHttpException &&
        (err.errorCode === "SESSION_EXPIRED" ||
          err.errorCode === "SESSION_REVOKED" ||
          err.errorCode === "IDENTITY_DOMAIN_MISMATCH")
      ) {
        throw err;
      }
    }

    await this.audit.record({
      actorDomain: "SYSTEM",
      systemActorKey:
        domain === "CUSTOMER" ? "auth.customer.guard" : "auth.platform.guard",
      action: "auth.guard.pre_mfa_token_blocked",
      resourceType: domain === "CUSTOMER" ? "User" : "PlatformOperator",
      resourceId: actorId,
      outcome: "DENIED",
      reason: errorCode,
      correlationId: traceId,
      metadata: { route: routeLabel, targetDomain: domain },
    });

    throw new AuthHttpException(
      errorCode,
      "Pre-MFA challenge tokens have zero operational privileges; complete TOTP verification first (MFA-T-04).",
      { traceId },
    );
  }

  private async recordCrossDomainDenialFromCustomerToken(
    rawCustomerToken: string,
    traceId: string,
    routeLabel: string,
  ): Promise<void> {
    try {
      if (!inspectPreMfaTokenDomain(rawCustomerToken)) {
        const resolved = await this.actorContext.resolveCustomerSession(
          rawCustomerToken,
          { touchLastSeen: false },
        );
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: resolved.actor.actorId,
          tenantId: resolved.actor.tenantId,
          organizationId: resolved.actor.organizationId,
          action: "auth.guard.identity_domain_mismatch",
          resourceType: "HttpRoute",
          resourceId: resolved.actor.actorId,
          outcome: "DENIED",
          reason: "IDENTITY_DOMAIN_MISMATCH_CUSTOMER_TO_PLATFORM",
          correlationId: traceId,
          metadata: { route: routeLabel },
        });
        return;
      }
    } catch {
      // Fall through to SYSTEM audit record if token is invalid/expired/pre-MFA
    }

    await this.audit.record({
      actorDomain: "SYSTEM",
      systemActorKey: "auth.platform.guard",
      action: "auth.guard.identity_domain_mismatch",
      resourceType: "HttpRoute",
      resourceId: NIL_UUID,
      outcome: "DENIED",
      reason: "IDENTITY_DOMAIN_MISMATCH_CUSTOMER_TO_PLATFORM",
      correlationId: traceId,
      metadata: { route: routeLabel },
    });
  }

  private async recordCrossDomainDenialFromPlatformToken(
    rawPlatformToken: string,
    traceId: string,
    routeLabel: string,
  ): Promise<void> {
    try {
      if (!inspectPreMfaTokenDomain(rawPlatformToken)) {
        const resolved = await this.actorContext.resolvePlatformSession(
          rawPlatformToken,
          { touchLastSeen: false },
        );
        await this.audit.record({
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: resolved.actor.actorId,
          action: "auth.guard.identity_domain_mismatch",
          resourceType: "HttpRoute",
          resourceId: resolved.actor.actorId,
          outcome: "DENIED",
          reason: "IDENTITY_DOMAIN_MISMATCH_PLATFORM_TO_CUSTOMER",
          correlationId: traceId,
          metadata: { route: routeLabel },
        });
        return;
      }
    } catch {
      // Fall through to SYSTEM audit record if token is invalid/expired/pre-MFA
    }

    await this.audit.record({
      actorDomain: "SYSTEM",
      systemActorKey: "auth.customer.guard",
      action: "auth.guard.identity_domain_mismatch",
      resourceType: "HttpRoute",
      resourceId: NIL_UUID,
      outcome: "DENIED",
      reason: "IDENTITY_DOMAIN_MISMATCH_PLATFORM_TO_CUSTOMER",
      correlationId: traceId,
      metadata: { route: routeLabel },
    });
  }
}

export {
  NuweraaGlobalAuthGuard as CustomerAuthGuard,
  NuweraaGlobalAuthGuard as PlatformAuthGuard,
};
