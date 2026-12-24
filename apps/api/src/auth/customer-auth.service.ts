import { Injectable } from "@nestjs/common";
import {
  AccountRecoveryStatusResponseDto,
  AuthLoginResponseDto,
  BootstrapResponseDto,
  canCustomerRoleInviteTarget,
  CreateCustomerInvitationRequestDto,
  CustomerBootstrapRequestDto,
  CustomerInvitationSummaryDto,
  CustomerLoginRequestDto,
  CustomerMembershipViewDto,
  CustomerRole,
  CustomerSessionResponseDto,
  CustomerUserSummaryDto,
  InitiateAccountRecoveryRequestDto,
  INVITATION_TTL_HOURS,
  InvitationCreatedResponseDto,
  LogoutResponseDto,
  MfaChallengeRequestDto,
  MfaChallengeResponseDto,
  MfaEnrollRequestDto,
  MfaEnrollResponseDto,
  MfaVerifyEnrollmentRequestDto,
  MfaVerifyEnrollmentResponseDto,
  RECOVERY_ACTION_TTL_MINUTES,
  RedeemAccountRecoveryRequestDto,
  RedeemInvitationRequestDto,
  RedeemInvitationResponseDto,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { ActorContextService } from "./actor-context.service";
import { AuthAuditService } from "./auth-audit.service";
import { AuthOutboxService } from "./auth-outbox.service";
import {
  AuthHttpException,
  isValidUuid,
  NIL_UUID,
  resolveCorrelationUuid,
} from "./auth.exception";
import {
  assertStrongPassword,
  consumePreMfaChallengeJti,
  decryptTotpSecret,
  defaultAuthRateLimiter,
  DEFAULT_SESSION_TTL_MS,
  encryptTotpSecret,
  generateOpaqueSessionToken,
  generateOpaqueWorkflowToken,
  generateRecoveryCodes,
  hashOpaqueToken,
  hashPassword,
  hashRecoveryCode,
  issuePreMfaChallengeToken,
  SlidingWindowRateLimiter,
  verifyPassword,
  verifyPreMfaChallengeToken,
  verifySecretConstantTime,
} from "./crypto.util";
import {
  buildOtpAuthUri,
  clearTotpReplayStateForActor,
  generateTotpSecret,
  verifyTotpCode,
} from "./totp.util";

const DUMMY_PASSWORD_HASH = hashPassword("NuweraaDummyTimingGuard!2026");
const DEV_FALLBACK_CUSTOMER_BOOTSTRAP_SECRET =
  "nuweraa-dev-customer-bootstrap-secret-v1.7";

const CUSTOMER_ROLE_PRECEDENCE: Readonly<Record<CustomerRole, number>> = {
  SUPER_ADMIN: 4,
  ADMIN: 3,
  TEAM_LEADER: 2,
  MEMBER: 1,
};

export interface IssuedSessionResult<TDto> {
  readonly dto: TDto;
  readonly rawSessionToken: string;
  readonly sessionExpiresAt: Date;
}

@Injectable()
export class CustomerAuthService {
  private readonly rateLimiter: SlidingWindowRateLimiter =
    defaultAuthRateLimiter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly actorContext: ActorContextService,
    private readonly audit: AuthAuditService,
    private readonly outbox: AuthOutboxService,
  ) {}

  private resolveCustomerBootstrapSecret(): string | null {
    const configured = process.env.NUWERAA_CUSTOMER_BOOTSTRAP_SECRET?.trim();
    if (configured && configured.length > 0) {
      return configured;
    }
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    return DEV_FALLBACK_CUSTOMER_BOOTSTRAP_SECRET;
  }

  private isCustomerBootstrapExpired(now: Date): boolean {
    const rawExp = process.env.NUWERAA_CUSTOMER_BOOTSTRAP_EXPIRES_AT?.trim();
    if (!rawExp) {
      return false;
    }
    const parsed = Date.parse(rawExp);
    return !Number.isFinite(parsed) || parsed <= now.getTime();
  }

  /* ------------------------------------------------------------------------ */
  /* 1. One-Time Non-Public Customer Super Admin Bootstrap (`MFA-T-01`)       */
  /* ------------------------------------------------------------------------ */

  public async bootstrap(
    dto: CustomerBootstrapRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<BootstrapResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    const tenantCode = dto?.tenantCode?.trim();
    const normalizedEmail = dto?.email?.trim().toLowerCase();
    const displayName = dto?.fullName?.trim();

    if (!tenantCode || !normalizedEmail || !displayName || !dto?.bootstrapSecret) {
      throw new AuthHttpException(
        "BOOTSTRAP_TOKEN_INVALID",
        "Bootstrap request is missing required fields.",
        { traceId },
      );
    }

    const expectedSecret = this.resolveCustomerBootstrapSecret();
    if (
      !expectedSecret ||
      this.isCustomerBootstrapExpired(now) ||
      !verifySecretConstantTime(dto.bootstrapSecret, expectedSecret)
    ) {
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.customer.bootstrap",
        action: "auth.customer.bootstrap.denied",
        resourceType: "Tenant",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "BOOTSTRAP_TOKEN_INVALID_OR_EXPIRED",
        correlationId: traceId,
        metadata: { tenantCode },
      });
      throw new AuthHttpException(
        "BOOTSTRAP_TOKEN_INVALID",
        "Invalid or expired customer bootstrap secret.",
        { traceId },
      );
    }

    const existingTenant = await this.prisma.tenant.findUnique({
      where: { tenantCode },
    });

    if (existingTenant) {
      if (existingTenant.lifecycleState === "DEACTIVATED") {
        throw new AuthHttpException(
          "TENANT_DEACTIVATED",
          "Cannot bootstrap a deactivated tenant (D-042).",
          { traceId },
        );
      }
      const existingOrg = await this.prisma.organization.findUnique({
        where: { tenantId: existingTenant.id },
      });
      if (existingOrg) {
        const existingUserCount = await this.prisma.user.count({
          where: { organizationId: existingOrg.id },
        });
        if (existingUserCount > 0) {
          await this.audit.record({
            actorDomain: "SYSTEM",
            systemActorKey: "auth.customer.bootstrap",
            tenantId: existingTenant.id,
            organizationId: existingOrg.id,
            action: "auth.customer.bootstrap.replay_blocked",
            resourceType: "Tenant",
            resourceId: existingTenant.id,
            outcome: "DENIED",
            reason: "BOOTSTRAP_ALREADY_COMPLETED",
            correlationId: traceId,
            metadata: { tenantCode },
          });
          throw new AuthHttpException(
            "BOOTSTRAP_ALREADY_COMPLETED",
            "Initial customer Super Admin bootstrap has already been completed for this tenant (MFA-T-01).",
            { traceId },
          );
        }
      }
    }

    assertStrongPassword(dto.password, traceId);
    const passwordHash = hashPassword(dto.password);

    const createdUser = await this.prisma.$transaction(async (tx: any) => {
      let tenant = await tx.tenant.findUnique({ where: { tenantCode } });
      if (!tenant) {
        tenant = await tx.tenant.create({
          data: {
            tenantCode,
            contactEmail: normalizedEmail,
            lifecycleState: "ACTIVE",
            createdAt: now,
            activatedAt: now,
          },
        });
      }

      let organization = await tx.organization.findUnique({
        where: { tenantId: tenant.id },
      });
      if (!organization) {
        organization = await tx.organization.create({
          data: {
            tenantId: tenant.id,
            name: tenantCode,
            timezone: "UTC",
            status: "ACTIVE",
            createdAt: now,
          },
        });
      }

      const existingCount = await tx.user.count({
        where: { organizationId: organization.id },
      });
      if (existingCount > 0) {
        throw new AuthHttpException(
          "BOOTSTRAP_ALREADY_COMPLETED",
          "Initial customer Super Admin bootstrap has already been completed for this tenant (MFA-T-01).",
          { traceId },
        );
      }

      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          displayName,
          email: normalizedEmail,
          passwordHash,
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "NOT_ENROLLED",
          createdAt: now,
        },
      });

      await tx.roleAssignment.create({
        data: {
          userId: user.id,
          role: "SUPER_ADMIN",
          status: "ACTIVE",
          effectiveFrom: now,
          reason: "ONE_TIME_BOOTSTRAP",
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: tenant.id,
          organizationId: organization.id,
          action: "auth.customer.bootstrap.completed",
          resourceType: "User",
          resourceId: user.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            role: "SUPER_ADMIN",
            accountState: "MFA_ENROLLMENT_PENDING",
          },
        },
        tx,
      );

      return user;
    });

    const challenge = issuePreMfaChallengeToken({
      domain: "CUSTOMER",
      actorId: createdUser.id,
      purpose: "MFA_ENROLL",
      nowMs: now.getTime(),
    });

    return {
      actorDomain: "CUSTOMER",
      actorId: createdUser.id,
      accountState: "MFA_ENROLLMENT_PENDING",
      nextStep: "MFA_ENROLL",
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 2. Customer Password Sign-In -> Pre-MFA Challenge Only (`MFA-T-04`)      */
  /* ------------------------------------------------------------------------ */

  public async login(
    dto: CustomerLoginRequestDto,
    options: { readonly correlationId?: string; readonly clientKey?: string; readonly now?: Date } = {},
  ): Promise<AuthLoginResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase() ?? "";
    const rateKey = `${normalizedEmail}|${options.clientKey ?? "default"}`;

    this.rateLimiter.assertAllowed("customer:login", rateKey, traceId, now.getTime());

    if (!normalizedEmail || typeof dto?.password !== "string" || !dto.password) {
      this.rateLimiter.recordFailure("customer:login", rateKey, now.getTime());
      throw new AuthHttpException(
        "INVALID_CREDENTIALS",
        "Invalid email or password.",
        { traceId },
      );
    }

    const candidates = await this.prisma.user.findMany({
      where: { email: normalizedEmail },
    });

    if (candidates.length === 0) {
      verifyPassword(dto.password, DUMMY_PASSWORD_HASH);
      this.rateLimiter.recordFailure("customer:login", rateKey, now.getTime());
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.customer.login",
        action: "auth.customer.login.failed",
        resourceType: "User",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "INVALID_CREDENTIALS",
        correlationId: traceId,
        metadata: { actorDomain: "CUSTOMER" },
      });
      throw new AuthHttpException(
        "INVALID_CREDENTIALS",
        "Invalid email or password.",
        { traceId },
      );
    }

    const matchedUsers = candidates.filter((u: any) =>
      verifyPassword(dto.password, u.passwordHash),
    );

    if (matchedUsers.length !== 1) {
      this.rateLimiter.recordFailure("customer:login", rateKey, now.getTime());
      const first = candidates[0];
      const firstOrg = await this.prisma.organization.findUnique({
        where: { id: first.organizationId },
      });
      if (firstOrg) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: first.id,
          tenantId: firstOrg.tenantId,
          organizationId: firstOrg.id,
          action: "auth.customer.login.failed",
          resourceType: "User",
          resourceId: first.id,
          outcome: "DENIED",
          reason: "INVALID_CREDENTIALS",
          correlationId: traceId,
        });
      }
      throw new AuthHttpException(
        "INVALID_CREDENTIALS",
        "Invalid email or password.",
        { traceId },
      );
    }

    const user = matchedUsers[0];
    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    const tenant = organization
      ? await this.prisma.tenant.findUnique({
          where: { id: organization.tenantId },
        })
      : null;

    if (!organization || !tenant) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context is unavailable.",
        { traceId },
      );
    }

    if (user.deactivatedAt !== null || user.accountStatus === "DEACTIVATED") {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: tenant.id,
        organizationId: organization.id,
        action: "auth.customer.login.denied",
        resourceType: "User",
        resourceId: user.id,
        outcome: "DENIED",
        reason: "ACCOUNT_DEACTIVATED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Customer account has been deactivated.",
        { traceId },
      );
    }

    if (user.accountStatus === "LOCKED") {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: tenant.id,
        organizationId: organization.id,
        action: "auth.customer.login.denied",
        resourceType: "User",
        resourceId: user.id,
        outcome: "DENIED",
        reason: "ACCOUNT_LOCKED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "ACCOUNT_LOCKED",
        "Customer account is locked.",
        { traceId },
      );
    }

    if (tenant.lifecycleState === "DEACTIVATED") {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: tenant.id,
        organizationId: organization.id,
        action: "auth.customer.login.denied",
        resourceType: "Tenant",
        resourceId: tenant.id,
        outcome: "DENIED",
        reason: "TENANT_DEACTIVATED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "TENANT_DEACTIVATED",
        "Tenant is deactivated; sign-in is disabled (D-042).",
        { traceId },
      );
    }

    if (
      tenant.lifecycleState === "PENDING" ||
      tenant.lifecycleState === "PROVISIONING"
    ) {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: tenant.id,
        organizationId: organization.id,
        action: "auth.customer.login.denied",
        resourceType: "Tenant",
        resourceId: tenant.id,
        outcome: "DENIED",
        reason: `TENANT_${tenant.lifecycleState}`,
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        `Tenant is currently ${tenant.lifecycleState} and not yet active.`,
        { traceId },
      );
    }

    this.rateLimiter.reset("customer:login", rateKey);

    const verifiedFactor = await this.prisma.customerMFAFactor.findFirst({
      where: { userId: user.id, status: "VERIFIED" },
    });

    const nextStep: "MFA_ENROLL" | "MFA_CHALLENGE" =
      user.mfaStatus === "VERIFIED" && verifiedFactor !== null
        ? "MFA_CHALLENGE"
        : "MFA_ENROLL";

    const challenge = issuePreMfaChallengeToken({
      domain: "CUSTOMER",
      actorId: user.id,
      purpose: nextStep,
      nowMs: now.getTime(),
    });

    await this.audit.record({
      actorDomain: "CUSTOMER",
      actorUserId: user.id,
      tenantId: tenant.id,
      organizationId: organization.id,
      action: "auth.customer.login.password_verified",
      resourceType: "User",
      resourceId: user.id,
      outcome: "SUCCESS",
      correlationId: traceId,
      metadata: { nextStep },
    });

    return {
      actorDomain: "CUSTOMER",
      nextStep,
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Customer TOTP MFA Enrollment & Verify-Before-Enable                   */
  /* ------------------------------------------------------------------------ */

  public async enrollMfa(
    dto: MfaEnrollRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<MfaEnrollResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    const claims = verifyPreMfaChallengeToken(
      dto?.challengeToken,
      "CUSTOMER",
      "MFA_ENROLL",
      { consume: false, nowMs: now.getTime(), traceId },
    );

    const user = await this.prisma.user.findUnique({
      where: { id: claims.actorId },
    });
    if (!user || user.deactivatedAt !== null || user.accountStatus === "DEACTIVATED") {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Customer account is not eligible for MFA enrollment.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context not found.",
        { traceId },
      );
    }

    const alreadyVerifiedFactor = await this.prisma.customerMFAFactor.findFirst({
      where: { userId: user.id, status: "VERIFIED" },
    });
    if (user.mfaStatus === "VERIFIED" && alreadyVerifiedFactor) {
      throw new AuthHttpException(
        "MFA_CHALLENGE_REQUIRED",
        "TOTP MFA is already enrolled; complete second-factor challenge or use audited D-037 recovery.",
        { traceId },
      );
    }

    const base32Secret = generateTotpSecret();
    const encryptedSecret = encryptTotpSecret(base32Secret);
    const otpauthUri = buildOtpAuthUri({
      issuer: "NUWERAA",
      accountName: user.email,
      secret: base32Secret,
    });

    const factor = await this.prisma.$transaction(async (tx: any) => {
      await tx.customerMFAFactor.updateMany({
        where: { userId: user.id, status: "PENDING" },
        data: { status: "REVOKED" },
      });

      const createdFactor = await tx.customerMFAFactor.create({
        data: {
          userId: user.id,
          factorType: "TOTP",
          encryptedSecret,
          status: "PENDING",
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: {
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "PENDING_VERIFICATION",
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: organization.tenantId,
          organizationId: organization.id,
          action: "auth.customer.mfa.enrollment_started",
          resourceType: "CustomerMFAFactor",
          resourceId: createdFactor.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: { factorType: "TOTP" },
        },
        tx,
      );

      return createdFactor;
    });

    return {
      enrollmentId: factor.id,
      otpauthUri,
      manualEntryKey: base32Secret,
      expiresAt: new Date(claims.exp).toISOString(),
    };
  }

  public async verifyMfaEnrollment(
    dto: MfaVerifyEnrollmentRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<IssuedSessionResult<MfaVerifyEnrollmentResponseDto>> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    const claims = verifyPreMfaChallengeToken(
      dto?.challengeToken,
      "CUSTOMER",
      "MFA_ENROLL",
      { consume: false, nowMs: now.getTime(), traceId },
    );

    this.rateLimiter.assertAllowed(
      "customer:totp",
      claims.actorId,
      traceId,
      now.getTime(),
    );

    if (!isValidUuid(dto?.enrollmentId)) {
      this.rateLimiter.recordFailure("customer:totp", claims.actorId, now.getTime());
      throw new AuthHttpException(
        "MFA_CODE_INVALID",
        "Invalid MFA enrollment identifier.",
        { traceId },
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: claims.actorId },
    });
    if (!user || user.deactivatedAt !== null || user.accountStatus === "DEACTIVATED") {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Customer account is deactivated.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context not found.",
        { traceId },
      );
    }

    const factor = await this.prisma.customerMFAFactor.findUnique({
      where: { id: dto.enrollmentId },
    });

    if (!factor || factor.userId !== user.id || factor.status !== "PENDING") {
      this.rateLimiter.recordFailure("customer:totp", claims.actorId, now.getTime());
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: organization.tenantId,
        organizationId: organization.id,
        action: "auth.customer.mfa.verify_failed",
        resourceType: "CustomerMFAFactor",
        resourceId: factor?.id ?? NIL_UUID,
        outcome: "DENIED",
        reason: "ENROLLMENT_NOT_PENDING",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "MFA_CODE_INVALID",
        "MFA enrollment factor is invalid or no longer pending.",
        { traceId },
      );
    }

    const base32Secret = decryptTotpSecret(factor.encryptedSecret);
    const verification = verifyTotpCode({
      actorDomain: "CUSTOMER",
      actorId: user.id,
      base32Secret,
      code: dto.totpCode,
      nowMs: now.getTime(),
    });

    if (!verification.valid) {
      this.rateLimiter.recordFailure("customer:totp", claims.actorId, now.getTime());
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: organization.tenantId,
        organizationId: organization.id,
        action: "auth.customer.mfa.verify_failed",
        resourceType: "CustomerMFAFactor",
        resourceId: factor.id,
        outcome: "DENIED",
        reason: `TOTP_${verification.reason ?? "INVALID"}`,
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "MFA_CODE_INVALID",
        "Invalid or replayed 6-digit TOTP verification code (MFA-T-05).",
        { traceId },
      );
    }

    consumePreMfaChallengeJti(claims.jti, claims.exp);
    this.rateLimiter.reset("customer:totp", claims.actorId);

    const { plaintextCodes, codeHashes } = generateRecoveryCodes();
    const { rawToken, tokenHash } = generateOpaqueSessionToken("CUSTOMER");
    const sessionExpiresAt = new Date(now.getTime() + DEFAULT_SESSION_TTL_MS);

    await this.prisma.$transaction(
      async (tx: any) => {
        await tx.customerMFAFactor.updateMany({
          where: { userId: user.id, NOT: { id: factor.id } },
          data: { status: "REVOKED" },
        });

        await tx.customerMFAFactor.update({
          where: { id: factor.id },
          data: {
            status: "VERIFIED",
            enrolledAt: now,
            lastVerifiedAt: now,
          },
        });

        await tx.customerMFARecoveryCode.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        });

        await tx.customerMFARecoveryCode.createMany({
          data: codeHashes.map((codeHash) => ({
            userId: user.id,
            codeHash,
            issuedAt: now,
          })),
        });

        await tx.user.update({
          where: { id: user.id },
          data: {
            accountStatus: "ACTIVE",
            mfaStatus: "VERIFIED",
          },
        });

        const session = await tx.customerAuthSession.create({
          data: {
            userId: user.id,
            sessionTokenHash: tokenHash,
            createdAt: now,
            expiresAt: sessionExpiresAt,
            mfaVerifiedAt: now,
            lastSeenAt: now,
          },
        });

        await this.audit.record(
          {
            actorDomain: "CUSTOMER",
            actorUserId: user.id,
            tenantId: organization.tenantId,
            organizationId: organization.id,
            action: "auth.customer.mfa.verified",
            resourceType: "CustomerMFAFactor",
            resourceId: factor.id,
            outcome: "SUCCESS",
            correlationId: traceId,
            metadata: {
              sessionId: session.id,
              recoveryCodesIssuedCount: plaintextCodes.length,
            },
          },
          tx,
        );
      },
      { maxWait: 5_000, timeout: 15_000 },
    );

    return {
      dto: {
        actorDomain: "CUSTOMER",
        mfaVerified: true,
        recoveryCodes: plaintextCodes,
        sessionExpiresAt: sessionExpiresAt.toISOString(),
      },
      rawSessionToken: rawToken,
      sessionExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Customer Second-Factor Challenge (TOTP or Single-Use Recovery Code)   */
  /* ------------------------------------------------------------------------ */

  public async completeMfaChallenge(
    dto: MfaChallengeRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<IssuedSessionResult<MfaChallengeResponseDto>> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    const claims = verifyPreMfaChallengeToken(
      dto?.challengeToken,
      "CUSTOMER",
      "MFA_CHALLENGE",
      { consume: false, nowMs: now.getTime(), traceId },
    );

    this.rateLimiter.assertAllowed(
      "customer:totp",
      claims.actorId,
      traceId,
      now.getTime(),
    );

    const user = await this.prisma.user.findUnique({
      where: { id: claims.actorId },
    });
    if (!user || user.deactivatedAt !== null || user.accountStatus === "DEACTIVATED") {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Customer account is deactivated.",
        { traceId },
      );
    }
    if (user.accountStatus === "LOCKED") {
      throw new AuthHttpException(
        "ACCOUNT_LOCKED",
        "Customer account is locked.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    const tenant = organization
      ? await this.prisma.tenant.findUnique({
          where: { id: organization.tenantId },
        })
      : null;

    if (!organization || !tenant) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context not found.",
        { traceId },
      );
    }
    if (tenant.lifecycleState === "DEACTIVATED") {
      throw new AuthHttpException(
        "TENANT_DEACTIVATED",
        "Tenant is deactivated (D-042).",
        { traceId },
      );
    }

    const hasTotp = typeof dto?.totpCode === "string" && dto.totpCode.trim().length > 0;
    const hasRecovery =
      typeof dto?.recoveryCode === "string" && dto.recoveryCode.trim().length > 0;

    if (!hasTotp && !hasRecovery) {
      this.rateLimiter.recordFailure("customer:totp", claims.actorId, now.getTime());
      throw new AuthHttpException(
        "MFA_CODE_INVALID",
        "A 6-digit TOTP code or unused recovery code is required.",
        { traceId },
      );
    }

    let usedRecoveryCode = false;
    let matchedRecoveryCodeId: string | null = null;
    let verifiedFactorId: string | null = null;

    if (hasTotp) {
      const factor = await this.prisma.customerMFAFactor.findFirst({
        where: { userId: user.id, status: "VERIFIED" },
      });
      if (!factor) {
        throw new AuthHttpException(
          "MFA_ENROLLMENT_REQUIRED",
          "No verified TOTP factor exists for this user.",
          { traceId },
        );
      }
      const base32Secret = decryptTotpSecret(factor.encryptedSecret);
      const verification = verifyTotpCode({
        actorDomain: "CUSTOMER",
        actorId: user.id,
        base32Secret,
        code: dto.totpCode!,
        nowMs: now.getTime(),
      });
      if (!verification.valid) {
        this.rateLimiter.recordFailure(
          "customer:totp",
          claims.actorId,
          now.getTime(),
        );
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: tenant.id,
          organizationId: organization.id,
          action: "auth.customer.mfa.challenge_failed",
          resourceType: "CustomerMFAFactor",
          resourceId: factor.id,
          outcome: "DENIED",
          reason: `TOTP_${verification.reason ?? "INVALID"}`,
          correlationId: traceId,
        });
        throw new AuthHttpException(
          "MFA_CODE_INVALID",
          "Invalid or replayed 6-digit TOTP code (MFA-T-05).",
          { traceId },
        );
      }
      verifiedFactorId = factor.id;
    } else {
      const candidateHash = hashRecoveryCode(dto.recoveryCode!);
      const allCodes = await this.prisma.customerMFARecoveryCode.findMany({
        where: { userId: user.id },
      });
      const matchingUnused = allCodes.find(
        (rc: any) =>
          rc.usedAt === null &&
          verifySecretConstantTime(rc.codeHash, candidateHash),
      );
      if (!matchingUnused) {
        this.rateLimiter.recordFailure(
          "customer:totp",
          claims.actorId,
          now.getTime(),
        );
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: tenant.id,
          organizationId: organization.id,
          action: "auth.customer.mfa.recovery_code_denied",
          resourceType: "User",
          resourceId: user.id,
          outcome: "DENIED",
          reason: "RECOVERY_CODE_INVALID_OR_ALREADY_USED",
          correlationId: traceId,
        });
        throw new AuthHttpException(
          "MFA_CODE_INVALID",
          "Invalid or already consumed recovery code (MFA-T-06).",
          { traceId },
        );
      }
      usedRecoveryCode = true;
      matchedRecoveryCodeId = matchingUnused.id;
    }

    consumePreMfaChallengeJti(claims.jti, claims.exp);
    this.rateLimiter.reset("customer:totp", claims.actorId);

    const { rawToken, tokenHash } = generateOpaqueSessionToken("CUSTOMER");
    const sessionExpiresAt = new Date(now.getTime() + DEFAULT_SESSION_TTL_MS);

    await this.prisma.$transaction(async (tx: any) => {
      if (usedRecoveryCode && matchedRecoveryCodeId) {
        const updated = await tx.customerMFARecoveryCode.updateMany({
          where: { id: matchedRecoveryCodeId, usedAt: null },
          data: { usedAt: now },
        });
        if (updated.count !== 1) {
          throw new AuthHttpException(
            "MFA_CODE_INVALID",
            "Recovery code was already consumed (MFA-T-06).",
            { traceId },
          );
        }
      } else if (verifiedFactorId) {
        await tx.customerMFAFactor.update({
          where: { id: verifiedFactorId },
          data: { lastVerifiedAt: now },
        });
      }

      const session = await tx.customerAuthSession.create({
        data: {
          userId: user.id,
          sessionTokenHash: tokenHash,
          createdAt: now,
          expiresAt: sessionExpiresAt,
          mfaVerifiedAt: now,
          lastSeenAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: tenant.id,
          organizationId: organization.id,
          action: "auth.customer.mfa.challenge_succeeded",
          resourceType: "CustomerAuthSession",
          resourceId: session.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: { usedRecoveryCode },
        },
        tx,
      );
    });

    return {
      dto: {
        actorDomain: "CUSTOMER",
        mfaVerified: true,
        usedRecoveryCode,
        sessionExpiresAt: sessionExpiresAt.toISOString(),
      },
      rawSessionToken: rawToken,
      sessionExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 5. Customer Session Introspection & Logout Revocation (`MFA-T-11`)       */
  /* ------------------------------------------------------------------------ */

  public getSession(
    actor: ResolvedCustomerActorContext,
    sessionExpiresAt: string,
  ): CustomerSessionResponseDto {
    return {
      authenticated: true,
      actor,
      sessionExpiresAt,
    };
  }

  public async logout(
    actor: ResolvedCustomerActorContext,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<LogoutResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    if (actor.sessionId) {
      await this.prisma.customerAuthSession.updateMany?.({
        where: { id: actor.sessionId, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    await this.audit.record({
      actorDomain: "CUSTOMER",
      actorUserId: actor.actorId,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      action: "auth.customer.session.revoked",
      resourceType: "CustomerAuthSession",
      resourceId: actor.sessionId ?? actor.actorId,
      outcome: "SUCCESS",
      correlationId: traceId,
    });

    return {
      revoked: true,
      revokedAt: now.toISOString(),
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 6. Single-Use 24h Customer Invitations (`MFA-T-03`, `MFA-T-08`, `MFA-T-09`) */
  /* ------------------------------------------------------------------------ */

  public async createInvitation(
    actor: ResolvedCustomerActorContext,
    dto: CreateCustomerInvitationRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<InvitationCreatedResponseDto> {
    return this.issueCustomerInvitationInternal(actor, dto, options);
  }

  public async issueCustomerInvitationInternal(
    actor: ResolvedCustomerActorContext,
    dto: CreateCustomerInvitationRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<InvitationCreatedResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase();

    if (!normalizedEmail || !dto?.targetRole) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invitation email and targetRole are required.",
        { traceId },
      );
    }

    // Enforce customer role invitation ceiling (MFA-T-08, MFA-T-09)
    if (!canCustomerRoleInviteTarget(actor.role, dto.targetRole)) {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "auth.customer.invitation.denied",
        resourceType: "CustomerInvitation",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "INVITATION_ROLE_CEILING_EXCEEDED",
        correlationId: traceId,
        metadata: {
          inviterRole: actor.role,
          targetRole: dto.targetRole,
        },
      });
      throw new AuthHttpException(
        "INVITATION_ROLE_CEILING_EXCEEDED",
        `Customer role ${actor.role} is prohibited from inviting role ${dto.targetRole} (MFA-T-09).`,
        { traceId },
      );
    }

    const requestedOuIds = Array.from(
      new Set((dto.organizationUnitScopeIds ?? []).filter(Boolean)),
    );

    // Validate all requested OrganizationUnits belong to actor.organizationId
    if (requestedOuIds.length > 0) {
      const units = await this.prisma.organizationUnit.findMany({
        where: {
          id: { in: requestedOuIds },
          organizationId: actor.organizationId,
        },
      });
      if (units.length !== requestedOuIds.length) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.invitation.denied",
          resourceType: "CustomerInvitation",
          resourceId: NIL_UUID,
          outcome: "DENIED",
          reason: "CROSS_ORGANIZATION_OU_SCOPE",
          correlationId: traceId,
        });
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "One or more OrganizationUnit scope IDs do not belong to your organization.",
          { traceId },
        );
      }
    }

    let verifiedTeam: any = null;
    if (dto.teamId) {
      if (!isValidUuid(dto.teamId)) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "Invalid initial team identifier.",
          { traceId },
        );
      }
      verifiedTeam = await this.prisma.team.findUnique({
        where: { id: dto.teamId },
      });
      if (!verifiedTeam || verifiedTeam.organizationId !== actor.organizationId) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.invitation.denied",
          resourceType: "CustomerInvitation",
          resourceId: NIL_UUID,
          outcome: "DENIED",
          reason: "CROSS_ORGANIZATION_TEAM_SCOPE",
          correlationId: traceId,
        });
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "Target Team does not belong to your organization.",
          { traceId },
        );
      }
    }

    // Enforce ADMIN OU & Team scope ceiling (D-043)
    if (actor.role === "ADMIN") {
      if (requestedOuIds.length > 0) {
        try {
          this.actorContext.assertCustomerOrganizationUnitScope(
            actor,
            requestedOuIds,
            traceId,
          );
        } catch (err) {
          await this.audit.record({
            actorDomain: "CUSTOMER",
            actorUserId: actor.actorId,
            tenantId: actor.tenantId,
            organizationId: actor.organizationId,
            action: "auth.customer.invitation.denied",
            resourceType: "CustomerInvitation",
            resourceId: NIL_UUID,
            outcome: "DENIED",
            reason: "ADMIN_OU_SCOPE_CEILING_EXCEEDED",
            correlationId: traceId,
          });
          throw err;
        }
      }

      if (verifiedTeam) {
        const adminOuSet = new Set(actor.organizationUnitScopeIds);
        if (!adminOuSet.has(verifiedTeam.organizationUnitId)) {
          await this.audit.record({
            actorDomain: "CUSTOMER",
            actorUserId: actor.actorId,
            tenantId: actor.tenantId,
            organizationId: actor.organizationId,
            action: "auth.customer.invitation.denied",
            resourceType: "CustomerInvitation",
            resourceId: NIL_UUID,
            outcome: "DENIED",
            reason: "ADMIN_TEAM_OUTSIDE_OU_SCOPE",
            correlationId: traceId,
          });
          throw new AuthHttpException(
            "SCOPE_DENIED",
            "Target Team belongs to an OrganizationUnit outside your ADMIN scope.",
            { traceId },
          );
        }
      }

      if (requestedOuIds.length === 0 && !verifiedTeam) {
        await this.audit.record({
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.invitation.denied",
          resourceType: "CustomerInvitation",
          resourceId: NIL_UUID,
          outcome: "DENIED",
          reason: "ADMIN_UNSCOPED_INVITATION_DENIED",
          correlationId: traceId,
        });
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "ADMIN invitations must specify an OrganizationUnit or Team within the inviter's assigned scope.",
          { traceId },
        );
      }
    }

    const { rawToken, tokenHash } = generateOpaqueWorkflowToken("cinv_");
    const expiresAt = new Date(
      now.getTime() + INVITATION_TTL_HOURS * 60 * 60 * 1000,
    );

    const invitation = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.customerInvitation.create({
        data: {
          organizationId: actor.organizationId,
          invitedByUserId: actor.actorId,
          invitedByPlatformOperatorId: null,
          initialTeamId: verifiedTeam ? verifiedTeam.id : null,
          inviteeEmail: normalizedEmail,
          intendedRole: dto.targetRole,
          tokenHash,
          expiresAt,
          status: "PENDING",
        },
      });

      for (const ouId of requestedOuIds) {
        await tx.customerInvitationScope.create({
          data: {
            invitationId: created.id,
            organizationUnitId: ouId,
            createdAt: now,
          },
        });
      }

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.invitation.created",
          resourceType: "CustomerInvitation",
          resourceId: created.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            targetRole: dto.targetRole,
            organizationUnitScopeIds: requestedOuIds,
            teamId: verifiedTeam?.id ?? null,
            expiresAt: expiresAt.toISOString(),
          },
        },
        tx,
      );

      return created;
    });

    this.outbox.enqueue({
      kind: "CUSTOMER_INVITATION",
      referenceId: invitation.id,
      recipientEmail: normalizedEmail,
      rawToken,
      expiresAt: expiresAt.toISOString(),
    });

    return {
      invitationId: invitation.id,
      actorDomain: "CUSTOMER",
      email: normalizedEmail,
      targetRole: dto.targetRole,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Supports `DEMO_01` / `DEMO_04` platform-operator-issued initial customer `SUPER_ADMIN`
   * invitation (`DB-CR-01` / `ck_customer_invitation_inviter_xor`).
   */
  public async createInitialSuperAdminInvitationByPlatformOperator(
    operator: ResolvedPlatformActorContext,
    params: {
      readonly organizationId: string;
      readonly email: string;
      readonly correlationId?: string;
      readonly now?: Date;
    },
  ): Promise<{
    readonly response: InvitationCreatedResponseDto;
    readonly rawInvitationToken: string;
  }> {
    const now = params.now ?? new Date();
    const traceId = resolveCorrelationUuid(params.correlationId);

    if (operator.role !== "PLATFORM_SUPER_ADMIN") {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Only PLATFORM_SUPER_ADMIN may issue initial customer SUPER_ADMIN onboarding invitations.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: params.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Target customer organization does not exist.",
        { traceId },
      );
    }

    const normalizedEmail = params.email.trim().toLowerCase();
    const { rawToken, tokenHash } = generateOpaqueWorkflowToken("cinv_");
    const expiresAt = new Date(
      now.getTime() + INVITATION_TTL_HOURS * 60 * 60 * 1000,
    );

    const invitation = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.customerInvitation.create({
        data: {
          organizationId: organization.id,
          invitedByUserId: null,
          invitedByPlatformOperatorId: operator.actorId,
          inviteeEmail: normalizedEmail,
          intendedRole: "SUPER_ADMIN",
          tokenHash,
          expiresAt,
          status: "PENDING",
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.actorId,
          tenantId: organization.tenantId,
          organizationId: organization.id,
          action: "auth.customer.initial_super_admin_invitation.created",
          resourceType: "CustomerInvitation",
          resourceId: created.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            targetRole: "SUPER_ADMIN",
            expiresAt: expiresAt.toISOString(),
          },
        },
        tx,
      );

      return created;
    });

    this.outbox.enqueue({
      kind: "CUSTOMER_INVITATION",
      referenceId: invitation.id,
      recipientEmail: normalizedEmail,
      rawToken,
      expiresAt: expiresAt.toISOString(),
    });

    return {
      response: {
        invitationId: invitation.id,
        actorDomain: "CUSTOMER",
        email: normalizedEmail,
        targetRole: "SUPER_ADMIN",
        expiresAt: expiresAt.toISOString(),
      },
      rawInvitationToken: rawToken,
    };
  }

  public async listInvitations(
    actor: ResolvedCustomerActorContext,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<CustomerInvitationSummaryDto[]> {
    const traceId = resolveCorrelationUuid(options.correlationId);
    const now = options.now ?? new Date();
    if (actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Only SUPER_ADMIN or ADMIN may list customer invitations.",
        { traceId },
      );
    }

    const invitations = await this.prisma.customerInvitation.findMany({
      where: {
        organizationId: actor.organizationId,
        ...(actor.role === "ADMIN" ? { invitedByUserId: actor.actorId } : {}),
      },
      orderBy: { expiresAt: "desc" },
    });
    const scopes = await this.prisma.customerInvitationScope.findMany({
      where: { invitationId: { in: invitations.map((i: any) => i.id) } },
    });
    const scopesByInvitation = new Map<string, string[]>();
    for (const scope of scopes as any[]) {
      const list = scopesByInvitation.get(scope.invitationId) ?? [];
      list.push(scope.organizationUnitId);
      scopesByInvitation.set(scope.invitationId, list);
    }

    return (invitations as any[]).map((inv) => {
      const expired =
        inv.status === "PENDING" &&
        inv.consumedAt === null &&
        new Date(inv.expiresAt).getTime() <= now.getTime();
      return {
        invitationId: inv.id,
        email: inv.inviteeEmail,
        intendedRole: inv.intendedRole as CustomerRole,
        status: (expired ? "EXPIRED" : inv.status) as CustomerInvitationSummaryDto["status"],
        expiresAt: new Date(inv.expiresAt).toISOString(),
        consumedAt: inv.consumedAt ? new Date(inv.consumedAt).toISOString() : null,
        createdByUserId: inv.invitedByUserId ?? null,
        createdByPlatformOperatorId: inv.invitedByPlatformOperatorId ?? null,
        teamId: inv.initialTeamId ?? null,
        organizationUnitScopeIds: scopesByInvitation.get(inv.id) ?? [],
      };
    });
  }

  public async revokeInvitation(
    actor: ResolvedCustomerActorContext,
    invitationId: string,
    options: {
      readonly correlationId?: string;
      readonly clientKey?: string;
      readonly now?: Date;
    } = {},
  ): Promise<CustomerInvitationSummaryDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const rateKey = `${actor.actorId}:${options.clientKey ?? "default"}`;
    this.rateLimiter.assertAllowed(
      "customer:invite-revoke",
      rateKey,
      traceId,
      now.getTime(),
    );
    this.rateLimiter.recordFailure(
      "customer:invite-revoke",
      rateKey,
      now.getTime(),
    );

    if (actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") {
      await this.recordInvitationDenial(
        actor,
        invitationId,
        "INVITATION_REVOKE_NOT_AUTHORIZED",
        traceId,
        { operation: "revoke", inviterRole: actor.role },
      );
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Only SUPER_ADMIN or ADMIN may revoke customer invitations.",
        { traceId },
      );
    }
    if (!isValidUuid(invitationId)) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invalid invitation identifier.",
        { traceId },
      );
    }
    const invitation = await this.prisma.customerInvitation.findUnique({
      where: { id: invitationId },
    });
    if (!invitation || invitation.organizationId !== actor.organizationId) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invitation not found.",
        { traceId },
      );
    }
    if (
      actor.role !== "SUPER_ADMIN" &&
      invitation.invitedByUserId !== actor.actorId
    ) {
      await this.recordInvitationDenial(
        actor,
        invitation.id,
        "INVITATION_REVOKE_NOT_AUTHORIZED",
        traceId,
        { operation: "revoke", inviterRole: actor.role },
      );
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "You are not authorized to revoke this invitation.",
        { traceId },
      );
    }
    if (invitation.status !== "PENDING" || invitation.consumedAt !== null) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Only pending invitations can be revoked.",
        { traceId },
      );
    }

    await this.prisma.$transaction(async (tx: any) => {
      const claimed = await tx.customerInvitation.updateMany({
        where: {
          id: invitation.id,
          organizationId: actor.organizationId,
          status: "PENDING",
          consumedAt: null,
        },
        data: { status: "REVOKED", consumedAt: now },
      });
      if (claimed.count !== 1) {
        throw new AuthHttpException(
          "INVITATION_INVALID_OR_EXPIRED",
          "Only pending invitations can be revoked.",
          { traceId },
        );
      }
      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: actor.actorId,
          tenantId: actor.tenantId,
          organizationId: actor.organizationId,
          action: "auth.customer.invitation.revoked",
          resourceType: "CustomerInvitation",
          resourceId: invitation.id,
          outcome: "SUCCESS",
          correlationId: traceId,
        },
        tx,
      );
    });

    const scopes = await this.prisma.customerInvitationScope.findMany({
      where: { invitationId: invitation.id },
    });
    return {
      invitationId: invitation.id,
      email: invitation.inviteeEmail,
      intendedRole: invitation.intendedRole as CustomerRole,
      status: "REVOKED",
      expiresAt: new Date(invitation.expiresAt).toISOString(),
      consumedAt: now.toISOString(),
      createdByUserId: invitation.invitedByUserId ?? null,
      createdByPlatformOperatorId: invitation.invitedByPlatformOperatorId ?? null,
      teamId: invitation.initialTeamId ?? null,
      organizationUnitScopeIds: (scopes as any[]).map((s) => s.organizationUnitId),
    };
  }

  public async resendInvitation(
    actor: ResolvedCustomerActorContext,
    invitationId: string,
    options: {
      readonly correlationId?: string;
      readonly clientKey?: string;
      readonly now?: Date;
    } = {},
  ): Promise<InvitationCreatedResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const rateKey = `${actor.actorId}:${options.clientKey ?? "default"}`;
    this.rateLimiter.assertAllowed(
      "customer:invite-resend",
      rateKey,
      traceId,
      now.getTime(),
    );
    this.rateLimiter.recordFailure(
      "customer:invite-resend",
      rateKey,
      now.getTime(),
    );

    if (actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") {
      await this.recordInvitationDenial(
        actor,
        invitationId,
        "INVITATION_RESEND_NOT_AUTHORIZED",
        traceId,
        { operation: "resend", inviterRole: actor.role },
      );
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Only SUPER_ADMIN or ADMIN may resend customer invitations.",
        { traceId },
      );
    }
    if (!isValidUuid(invitationId)) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invalid invitation identifier.",
        { traceId },
      );
    }
    const invitation = await this.prisma.customerInvitation.findUnique({
      where: { id: invitationId },
    });
    if (!invitation || invitation.organizationId !== actor.organizationId) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invitation not found.",
        { traceId },
      );
    }
    if (
      actor.role !== "SUPER_ADMIN" &&
      invitation.invitedByUserId !== actor.actorId
    ) {
      await this.recordInvitationDenial(
        actor,
        invitation.id,
        "INVITATION_RESEND_NOT_AUTHORIZED",
        traceId,
        { operation: "resend", inviterRole: actor.role },
      );
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "You are not authorized to resend this invitation.",
        { traceId },
      );
    }
    if (invitation.status === "ACCEPTED" || invitation.consumedAt !== null) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Accepted invitations cannot be resent.",
        { traceId },
      );
    }

    // Revalidate role ceiling and ADMIN scope against current server-resolved authority.
    const intendedRole = invitation.intendedRole as CustomerRole;
    if (!canCustomerRoleInviteTarget(actor.role, intendedRole)) {
      await this.recordInvitationDenial(
        actor,
        invitation.id,
        "INVITATION_ROLE_CEILING_EXCEEDED",
        traceId,
        { operation: "resend", inviterRole: actor.role, targetRole: intendedRole },
      );
      throw new AuthHttpException(
        "INVITATION_ROLE_CEILING_EXCEEDED",
        `Customer role ${actor.role} is prohibited from inviting role ${intendedRole} (MFA-T-09).`,
        { traceId },
      );
    }

    const scopes = await this.prisma.customerInvitationScope.findMany({
      where: { invitationId: invitation.id },
    });
    const scopeOuIds = (scopes as any[]).map(
      (scope) => scope.organizationUnitId as string,
    );

    if (actor.role === "ADMIN") {
      if (scopeOuIds.length === 0 && !invitation.initialTeamId) {
        await this.recordInvitationDenial(
          actor,
          invitation.id,
          "ADMIN_UNSCOPED_INVITATION_DENIED",
          traceId,
          { operation: "resend", inviterRole: actor.role },
        );
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "ADMIN invitations must specify an OrganizationUnit or Team within the inviter's assigned scope.",
          { traceId },
        );
      }
      if (scopeOuIds.length > 0) {
        try {
          this.actorContext.assertCustomerOrganizationUnitScope(
            actor,
            scopeOuIds,
            traceId,
          );
        } catch (err) {
          await this.recordInvitationDenial(
            actor,
            invitation.id,
            "ADMIN_OU_SCOPE_CEILING_EXCEEDED",
            traceId,
            { operation: "resend", inviterRole: actor.role },
          );
          throw err;
        }
      }
      if (invitation.initialTeamId) {
        const team = await this.prisma.team.findUnique({
          where: { id: invitation.initialTeamId },
        });
        const adminOuScope = new Set(actor.organizationUnitScopeIds);
        if (
          !team ||
          team.organizationId !== actor.organizationId ||
          !adminOuScope.has(team.organizationUnitId)
        ) {
          await this.recordInvitationDenial(
            actor,
            invitation.id,
            "ADMIN_TEAM_OUTSIDE_OU_SCOPE",
            traceId,
            { operation: "resend", inviterRole: actor.role },
          );
          throw new AuthHttpException(
            "SCOPE_DENIED",
            "Target Team belongs to an OrganizationUnit outside your ADMIN scope.",
            { traceId },
          );
        }
      }
    }

    const { rawToken, tokenHash } = generateOpaqueWorkflowToken("cinv_");
    const expiresAt = new Date(
      now.getTime() + INVITATION_TTL_HOURS * 60 * 60 * 1000,
    );

    const result = await this.prisma.$transaction(async (tx: any) => {
      if (invitation.status === "PENDING" && invitation.consumedAt === null) {
        const claimed = await tx.customerInvitation.updateMany({
          where: {
            id: invitation.id,
            organizationId: actor.organizationId,
            status: "PENDING",
            consumedAt: null,
          },
          data: { status: "REVOKED", consumedAt: now },
        });
        if (claimed.count !== 1) {
          throw new AuthHttpException(
            "INVITATION_INVALID_OR_EXPIRED",
            "Invitation is no longer pending.",
            { traceId },
          );
        }
      }
      const created = await tx.customerInvitation.create({
        data: {
          organizationId: invitation.organizationId,
          invitedByUserId: actor.actorId,
          invitedByPlatformOperatorId: null,
          initialTeamId: invitation.initialTeamId ?? null,
          inviteeEmail: invitation.inviteeEmail,
          intendedRole: invitation.intendedRole,
          tokenHash,
          expiresAt,
          status: "PENDING",
        },
      });
      for (const scope of scopes as any[]) {
        await tx.customerInvitationScope.create({
          data: { invitationId: created.id, organizationUnitId: scope.organizationUnitId, createdAt: now },
        });
      }
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: "auth.customer.invitation.resent",
        resourceType: "CustomerInvitation",
        resourceId: created.id,
        outcome: "SUCCESS",
        correlationId: traceId,
        metadata: {
          previousInvitationId: invitation.id,
          intendedRole,
          organizationUnitScopeIds: scopeOuIds,
          teamId: invitation.initialTeamId ?? null,
          expiresAt: expiresAt.toISOString(),
        },
      }, tx);
      return created;
    });

    this.outbox.enqueue({
      kind: "CUSTOMER_INVITATION",
      referenceId: result.id,
      recipientEmail: result.inviteeEmail,
      rawToken,
      expiresAt: expiresAt.toISOString(),
    });

    return {
      invitationId: result.id,
      actorDomain: "CUSTOMER",
      email: result.inviteeEmail,
      targetRole: result.intendedRole as CustomerRole,
      expiresAt: expiresAt.toISOString(),
    };
  }

  private isActiveEffectiveWindow(
    startAt: Date | string,
    endAt: Date | string | null | undefined,
    now: Date,
  ): boolean {
    const startsAt = new Date(startAt).getTime();
    const endsAt = endAt ? new Date(endAt).getTime() : null;
    return (
      startsAt <= now.getTime() &&
      (endsAt === null || endsAt > now.getTime())
    );
  }

  private filterActiveRoleAssignments(
    assignments: readonly any[],
    now: Date,
  ): any[] {
    return assignments.filter(
      (ra) =>
        ra.status === "ACTIVE" &&
        this.isActiveEffectiveWindow(ra.effectiveFrom, ra.effectiveTo, now),
    );
  }

  private async recordInvitationDenial(
    actor: ResolvedCustomerActorContext,
    resourceId: string,
    reason: string,
    traceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.record({
      actorDomain: "CUSTOMER",
      actorUserId: actor.actorId,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      action: "auth.customer.invitation.denied",
      resourceType: "CustomerInvitation",
      resourceId: isValidUuid(resourceId) ? resourceId : NIL_UUID,
      outcome: "DENIED",
      reason,
      correlationId: traceId,
      ...(metadata ? { metadata } : {}),
    });
  }

  private async resolveScopeVisibleUserIds(
    actor: ResolvedCustomerActorContext,
    userIds: readonly string[],
    now: Date,
  ): Promise<Set<string>> {
    const visible = new Set<string>([actor.actorId]);
    if (userIds.length === 0) return visible;

    const adminOuScope = new Set(actor.organizationUnitScopeIds);
    const adminTeamScope = new Set(actor.teamScopeIds);

    const activeAssignments = this.filterActiveRoleAssignments(
      await this.prisma.roleAssignment.findMany({
        where: { userId: { in: [...userIds] }, status: "ACTIVE" },
      }),
      now,
    );
    if (activeAssignments.length > 0) {
      const scopes = await this.prisma.roleAssignmentScope.findMany({
        where: {
          roleAssignmentId: { in: activeAssignments.map((ra: any) => ra.id) },
        },
      });
      const userByAssignment = new Map<string, string>(
        activeAssignments.map((ra: any) => [ra.id, ra.userId]),
      );
      for (const scope of scopes as any[]) {
        const scopeUserId = userByAssignment.get(scope.roleAssignmentId);
        if (scopeUserId && adminOuScope.has(scope.organizationUnitId)) {
          visible.add(scopeUserId);
        }
      }
    }

    const teamMemberships = await this.prisma.teamMembership.findMany({
      where: { memberUserId: { in: [...userIds] }, status: "ACTIVE" },
    });
    for (const membership of teamMemberships as any[]) {
      if (
        adminTeamScope.has(membership.teamId) &&
        this.isActiveEffectiveWindow(membership.startAt, membership.endAt, now)
      ) {
        visible.add(membership.memberUserId);
      }
    }

    const leaderAssignments = await this.prisma.teamLeaderAssignment.findMany({
      where: { teamLeaderUserId: { in: [...userIds] }, status: "ACTIVE" },
    });
    for (const assignment of leaderAssignments as any[]) {
      if (
        adminTeamScope.has(assignment.teamId) &&
        this.isActiveEffectiveWindow(assignment.startAt, assignment.endAt, now)
      ) {
        visible.add(assignment.teamLeaderUserId);
      }
    }

    return visible;
  }

  private async filterAdminDirectoryRoleAssignments(
    actor: ResolvedCustomerActorContext,
    assignments: readonly any[],
    now: Date,
  ): Promise<{
    assignments: any[];
    scopeByAssignmentId: Map<string, string[]>;
  }> {
    const assignmentIds = assignments.map((a) => a.id as string);
    const scopes =
      assignmentIds.length > 0
        ? await this.prisma.roleAssignmentScope.findMany({
            where: { roleAssignmentId: { in: assignmentIds } },
          })
        : [];
    const ouScope = new Set(actor.organizationUnitScopeIds);
    const teamScope = new Set(actor.teamScopeIds);
    const scopeByAssignmentId = new Map<string, string[]>();
    for (const scope of scopes as any[]) {
      const list = scopeByAssignmentId.get(scope.roleAssignmentId) ?? [];
      list.push(scope.organizationUnitId);
      scopeByAssignmentId.set(scope.roleAssignmentId, list);
    }

    const visibleTeamUserIds = new Set<string>();
    const candidateUserIds = assignments.map((a) => a.userId as string);
    if (candidateUserIds.length > 0) {
      const memberships = await this.prisma.teamMembership.findMany({
        where: { memberUserId: { in: candidateUserIds }, status: "ACTIVE" },
      });
      for (const membership of memberships as any[]) {
        if (
          teamScope.has(membership.teamId) &&
          this.isActiveEffectiveWindow(
            membership.startAt,
            membership.endAt,
            now,
          )
        ) {
          visibleTeamUserIds.add(membership.memberUserId);
        }
      }
      const leaders = await this.prisma.teamLeaderAssignment.findMany({
        where: { teamLeaderUserId: { in: candidateUserIds }, status: "ACTIVE" },
      });
      for (const leader of leaders as any[]) {
        if (
          teamScope.has(leader.teamId) &&
          this.isActiveEffectiveWindow(leader.startAt, leader.endAt, now)
        ) {
          visibleTeamUserIds.add(leader.teamLeaderUserId);
        }
      }
    }

    const filteredAssignments: any[] = [];
    const scopedOuByAssignmentId = new Map<string, string[]>();
    for (const assignment of assignments as any[]) {
      const assignmentScopes = scopeByAssignmentId.get(assignment.id) ?? [];
      if (assignmentScopes.length === 0) {
        if (
          !visibleTeamUserIds.has(assignment.userId) ||
          (assignment.role !== "MEMBER" &&
            assignment.role !== "TEAM_LEADER")
        ) {
          continue;
        }
        filteredAssignments.push(assignment);
        continue;
      }
      const inScopeOus = assignmentScopes.filter((ouId) => ouScope.has(ouId));
      if (inScopeOus.length === 0) continue;
      filteredAssignments.push(assignment);
      scopedOuByAssignmentId.set(assignment.id, inScopeOus);
    }

    return {
      assignments: filteredAssignments,
      scopeByAssignmentId: scopedOuByAssignmentId,
    };
  }

  public async listUsers(
    actor: ResolvedCustomerActorContext,
    options: { readonly now?: Date } = {},
  ): Promise<CustomerUserSummaryDto[]> {
    const now = options.now ?? new Date();
    if (actor.role !== "SUPER_ADMIN" && actor.role !== "ADMIN") {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Only SUPER_ADMIN or ADMIN may list users.",
      );
    }
    const users = await this.prisma.user.findMany({
      where: { organizationId: actor.organizationId },
      orderBy: { createdAt: "desc" },
    });
    const allUserIds = (users as any[]).map((u) => u.id as string);
    const visibleUserIds =
      actor.role === "ADMIN"
        ? await this.resolveScopeVisibleUserIds(actor, allUserIds, now)
        : null;
    const visibleUsers =
      visibleUserIds === null
        ? (users as any[])
        : (users as any[]).filter((u) => visibleUserIds.has(u.id));
    if (visibleUsers.length === 0) return [];

    let activeAssignments = this.filterActiveRoleAssignments(
      await this.prisma.roleAssignment.findMany({
        where: {
          userId: { in: visibleUsers.map((u) => u.id) },
          status: "ACTIVE",
        },
      }),
      now,
    );
    if (actor.role === "ADMIN") {
      activeAssignments = (
        await this.filterAdminDirectoryRoleAssignments(
          actor,
          activeAssignments,
          now,
        )
      ).assignments;
    }
    const roleByUser = new Map<string, CustomerRole>();
    for (const ra of activeAssignments as any[]) {
      const candidateRole = ra.role as CustomerRole;
      const existingRole = roleByUser.get(ra.userId);
      if (
        !existingRole ||
        CUSTOMER_ROLE_PRECEDENCE[candidateRole] >
          CUSTOMER_ROLE_PRECEDENCE[existingRole]
      ) {
        roleByUser.set(ra.userId, candidateRole);
      }
    }
    return visibleUsers.map((u) => ({
      userId: u.id,
      displayName: u.displayName,
      email: u.email,
      accountStatus: u.accountStatus,
      mfaStatus: u.mfaStatus,
      role: roleByUser.get(u.id) ?? null,
      createdAt: new Date(u.createdAt).toISOString(),
    }));
  }

  public async listMemberships(
    actor: ResolvedCustomerActorContext,
    options: { readonly now?: Date } = {},
  ): Promise<CustomerMembershipViewDto[]> {
    const now = options.now ?? new Date();
    let userIds: string[];

    if (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN") {
      const orgUsers = await this.prisma.user.findMany({
        where: { organizationId: actor.organizationId },
        select: { id: true },
      });
      const orgUserIds = (orgUsers as any[]).map((u) => u.id as string);
      if (actor.role === "ADMIN") {
        const visibleUserIds = await this.resolveScopeVisibleUserIds(
          actor,
          orgUserIds,
          now,
        );
        userIds = orgUserIds.filter((id) => visibleUserIds.has(id));
      } else {
        userIds = orgUserIds;
      }
    } else {
      userIds = [actor.actorId];
    }
    if (userIds.length === 0) return [];

    let activeAssignments = this.filterActiveRoleAssignments(
      await this.prisma.roleAssignment.findMany({
        where: { userId: { in: userIds }, status: "ACTIVE" },
      }),
      now,
    );
    let scopeByRa: Map<string, string[]>;
    if (actor.role === "ADMIN") {
      const filtered = await this.filterAdminDirectoryRoleAssignments(
        actor,
        activeAssignments,
        now,
      );
      activeAssignments = filtered.assignments;
      scopeByRa = filtered.scopeByAssignmentId;
    } else {
      const activeAssignmentIds = activeAssignments.map(
        (ra: any) => ra.id as string,
      );
      const scopes =
        activeAssignmentIds.length > 0
          ? await this.prisma.roleAssignmentScope.findMany({
              where: { roleAssignmentId: { in: activeAssignmentIds } },
            })
          : [];
      scopeByRa = new Map<string, string[]>();
      for (const s of scopes as any[]) {
        const list = scopeByRa.get(s.roleAssignmentId) ?? [];
        list.push(s.organizationUnitId);
        scopeByRa.set(s.roleAssignmentId, list);
      }
    }
    const roleByUser = new Map<
      string,
      { role: CustomerRole; ouIds: Set<string> }
    >();
    for (const ra of activeAssignments as any[]) {
      const candidateRole = ra.role as CustomerRole;
      const existing = roleByUser.get(ra.userId);
      if (!existing) {
        roleByUser.set(ra.userId, {
          role: candidateRole,
          ouIds: new Set(scopeByRa.get(ra.id) ?? []),
        });
      } else {
        if (
          CUSTOMER_ROLE_PRECEDENCE[candidateRole] >
          CUSTOMER_ROLE_PRECEDENCE[existing.role]
        ) {
          existing.role = candidateRole;
        }
        for (const scopeId of scopeByRa.get(ra.id) ?? []) {
          existing.ouIds.add(scopeId);
        }
      }
    }

    const adminTeamScope =
      actor.role === "ADMIN" ? new Set(actor.teamScopeIds) : null;
    const adminOuScope =
      actor.role === "ADMIN" ? new Set(actor.organizationUnitScopeIds) : null;
    const teamMemberships = (
      await this.prisma.teamMembership.findMany({
        where: { memberUserId: { in: userIds }, status: "ACTIVE" },
      })
    ).filter((membership: any) =>
      this.isActiveEffectiveWindow(
        membership.startAt,
        membership.endAt,
        now,
      ),
    );
    const teamLeaderAssignments = (
      await this.prisma.teamLeaderAssignment.findMany({
        where: { teamLeaderUserId: { in: userIds }, status: "ACTIVE" },
      })
    ).filter((assignment: any) =>
      this.isActiveEffectiveWindow(
        assignment.startAt,
        assignment.endAt,
        now,
      ),
    );
    const teamIds = Array.from(
      new Set([
        ...(teamMemberships as any[]).map((m) => m.teamId),
        ...(teamLeaderAssignments as any[]).map((t) => t.teamId),
      ]),
    );
    const teams =
      teamIds.length > 0
        ? await this.prisma.team.findMany({ where: { id: { in: teamIds } } })
        : [];
    const teamById = new Map((teams as any[]).map((t) => [t.id, t]));

    const byUser = new Map<string, CustomerMembershipViewDto["teams"][number][]>();
    for (const id of userIds) byUser.set(id, []);
    for (const m of teamMemberships as any[]) {
      const team = teamById.get(m.teamId);
      if (
        !team ||
        team.organizationId !== actor.organizationId ||
        team.status === "DEACTIVATED" ||
        team.status === "INACTIVE" ||
        (adminTeamScope !== null &&
          !adminTeamScope.has(team.id)) ||
        (adminOuScope !== null &&
          !adminOuScope.has(team.organizationUnitId))
      ) {
        continue;
      }
      byUser.get(m.memberUserId)?.push({
        teamId: team.id,
        teamName: team.name,
        organizationUnitId: team.organizationUnitId,
        relationship: "MEMBER",
        isPrimary: Boolean(m.isPrimary),
      });
    }
    for (const tl of teamLeaderAssignments as any[]) {
      const team = teamById.get(tl.teamId);
      if (
        !team ||
        team.organizationId !== actor.organizationId ||
        team.status === "DEACTIVATED" ||
        team.status === "INACTIVE" ||
        (adminTeamScope !== null &&
          !adminTeamScope.has(team.id)) ||
        (adminOuScope !== null &&
          !adminOuScope.has(team.organizationUnitId))
      ) {
        continue;
      }
      byUser.get(tl.teamLeaderUserId)?.push({
        teamId: team.id,
        teamName: team.name,
        organizationUnitId: team.organizationUnitId,
        relationship: "TEAM_LEADER",
        isPrimary: null,
      });
    }

    return userIds.map((userId) => {
      const roleInfo = roleByUser.get(userId);
      return {
        userId,
        role: roleInfo?.role ?? null,
        organizationUnitIds: roleInfo ? Array.from(roleInfo.ouIds) : [],
        teams: byUser.get(userId) ?? [],
      };
    });
  }

  public async redeemInvitation(
    dto: RedeemInvitationRequestDto,
    options: { readonly correlationId?: string; readonly clientKey?: string; readonly now?: Date } = {},
  ): Promise<RedeemInvitationResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const rateKey = options.clientKey ?? "customer-invite-redeem";

    this.rateLimiter.assertAllowed(
      "customer:invite-redeem",
      rateKey,
      traceId,
      now.getTime(),
    );

    if (
      typeof dto?.invitationToken !== "string" ||
      dto.invitationToken.trim().length < 16
    ) {
      this.rateLimiter.recordFailure(
        "customer:invite-redeem",
        rateKey,
        now.getTime(),
      );
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invalid or expired invitation token (MFA-T-03).",
        { traceId },
      );
    }

    const tokenHash = hashOpaqueToken(dto.invitationToken.trim());
    const invitation = await this.prisma.customerInvitation.findUnique({
      where: { tokenHash },
    });

    if (
      !invitation ||
      invitation.status !== "PENDING" ||
      invitation.consumedAt !== null ||
      new Date(invitation.expiresAt).getTime() <= now.getTime()
    ) {
      this.rateLimiter.recordFailure(
        "customer:invite-redeem",
        rateKey,
        now.getTime(),
      );
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.customer.invitation",
        action: "auth.customer.invitation.redeem_denied",
        resourceType: "CustomerInvitation",
        resourceId: invitation?.id ?? NIL_UUID,
        outcome: "DENIED",
        reason: "INVITATION_INVALID_EXPIRED_OR_CONSUMED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invitation token is invalid, expired (>24h), or has already been redeemed (MFA-T-03).",
        { traceId },
      );
    }

    assertStrongPassword(dto.password, traceId);

    const organization = await this.prisma.organization.findUnique({
      where: { id: invitation.organizationId },
    });
    const tenant = organization
      ? await this.prisma.tenant.findUnique({
          where: { id: organization.tenantId },
        })
      : null;

    if (!organization || !tenant) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Target organization context is unavailable.",
        { traceId },
      );
    }
    if (tenant.lifecycleState === "DEACTIVATED") {
      throw new AuthHttpException(
        "TENANT_DEACTIVATED",
        "Cannot redeem invitation for a deactivated tenant (D-042).",
        { traceId },
      );
    }

    const passwordHash = hashPassword(dto.password);
    const normalizedEmail = invitation.inviteeEmail.trim().toLowerCase();
    const displayName =
      dto.fullName?.trim() || normalizedEmail.split("@")[0] || "Customer User";

    const invitationScopes =
      await this.prisma.customerInvitationScope.findMany({
        where: { invitationId: invitation.id },
      });

    const user = await this.prisma.$transaction(async (tx: any) => {
      const claimResult = await tx.customerInvitation.updateMany({
        where: {
          id: invitation.id,
          status: "PENDING",
          consumedAt: null,
        },
        data: {
          consumedAt: now,
          status: "ACCEPTED",
        },
      });
      if (claimResult.count !== 1) {
        throw new AuthHttpException(
          "INVITATION_INVALID_OR_EXPIRED",
          "Invitation token has already been redeemed (MFA-T-03).",
          { traceId },
        );
      }

      const existingUser = await tx.user.findUnique({
        where: {
          organizationId_email: {
            organizationId: organization.id,
            email: normalizedEmail,
          },
        },
      });
      if (existingUser) {
        throw new AuthHttpException(
          "INVITATION_INVALID_OR_EXPIRED",
          "An account already exists for this organization email.",
          { traceId },
        );
      }

      const createdUser = await tx.user.create({
        data: {
          organizationId: organization.id,
          displayName,
          email: normalizedEmail,
          passwordHash,
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "NOT_ENROLLED",
          createdAt: now,
        },
      });

      await tx.customerInvitation.update({
        where: { id: invitation.id },
        data: { acceptedUserId: createdUser.id },
      });

      const roleAssignment = await tx.roleAssignment.create({
        data: {
          userId: createdUser.id,
          assignedByUserId: invitation.invitedByUserId ?? null,
          role: invitation.intendedRole as CustomerRole,
          status: "ACTIVE",
          effectiveFrom: now,
          reason: "INVITATION_REDEEMED",
        },
      });

      for (const scope of invitationScopes) {
        await tx.roleAssignmentScope.create({
          data: {
            roleAssignmentId: roleAssignment.id,
            organizationUnitId: scope.organizationUnitId,
            createdAt: now,
          },
        });
      }

      if (invitation.initialTeamId) {
        if (invitation.intendedRole === "TEAM_LEADER") {
          await tx.teamLeaderAssignment.create({
            data: {
              teamId: invitation.initialTeamId,
              teamLeaderUserId: createdUser.id,
              assignedByUserId: invitation.invitedByUserId ?? null,
              startAt: now,
              status: "ACTIVE",
            },
          });
        } else if (invitation.intendedRole === "MEMBER") {
          await tx.teamMembership.create({
            data: {
              teamId: invitation.initialTeamId,
              memberUserId: createdUser.id,
              createdByUserId: invitation.invitedByUserId ?? null,
              startAt: now,
              isPrimary: true,
              status: "ACTIVE",
            },
          });
        }
      }

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: createdUser.id,
          tenantId: tenant.id,
          organizationId: organization.id,
          action: "auth.customer.invitation.redeemed",
          resourceType: "CustomerInvitation",
          resourceId: invitation.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            grantedRole: invitation.intendedRole,
            accountState: "MFA_ENROLLMENT_PENDING",
          },
        },
        tx,
      );

      return createdUser;
    });

    this.rateLimiter.reset("customer:invite-redeem", rateKey);

    const challenge = issuePreMfaChallengeToken({
      domain: "CUSTOMER",
      actorId: user.id,
      purpose: "MFA_ENROLL",
      nowMs: now.getTime(),
    });

    return {
      actorDomain: "CUSTOMER",
      actorId: user.id,
      accountState: "MFA_ENROLLMENT_PENDING",
      nextStep: "MFA_ENROLL",
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 7. D-037 30-Minute Audited Account & MFA Recovery (`MFA-T-07`)           */
  /* ------------------------------------------------------------------------ */

  public async initiateRecovery(
    dto: InitiateAccountRecoveryRequestDto,
    options: { readonly correlationId?: string; readonly clientKey?: string; readonly now?: Date } = {},
  ): Promise<AccountRecoveryStatusResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase() ?? "";
    const reason = dto?.reason?.trim() ?? "";
    const rateKey = `${normalizedEmail}|${options.clientKey ?? "recovery"}`;

    this.rateLimiter.assertAllowed(
      "customer:recovery",
      rateKey,
      traceId,
      now.getTime(),
    );

    const expiresAt = new Date(
      now.getTime() + RECOVERY_ACTION_TTL_MINUTES * 60 * 1000,
    );

    if (!normalizedEmail || reason.length < 3) {
      this.rateLimiter.recordFailure("customer:recovery", rateKey, now.getTime());
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Recovery initiation requires a valid email and reason.",
        { traceId },
      );
    }

    const candidates = await this.prisma.user.findMany({
      where: { email: normalizedEmail },
    });

    if (candidates.length !== 1) {
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.customer.recovery",
        action: "auth.customer.recovery.initiate_unknown",
        resourceType: "RecoveryCase",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "TARGET_ACCOUNT_UNRESOLVED",
        correlationId: traceId,
      });
      return {
        recoveryCaseId: randomUUID(),
        status: "PENDING_APPROVAL",
        expiresAt: expiresAt.toISOString(),
        requiresOperatorOrSuperAdminApproval: true,
      };
    }

    const user = candidates[0];
    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context not found.",
        { traceId },
      );
    }

    const roleAssignments = await this.prisma.roleAssignment.findMany({
      where: { userId: user.id, status: "ACTIVE" },
    });
    const isSuperAdmin = roleAssignments.some(
      (ra: any) => ra.role === "SUPER_ADMIN",
    );

    // MFA-T-07: Super Admin / Co-Super Admin self-service recovery is strictly denied;
    // must follow operator-assisted audited verification path.
    if (isSuperAdmin) {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: user.id,
        tenantId: organization.tenantId,
        organizationId: organization.id,
        action: "auth.customer.recovery.self_service_denied",
        resourceType: "User",
        resourceId: user.id,
        outcome: "DENIED",
        reason: "SUPER_ADMIN_OPERATOR_ASSISTED_RECOVERY_REQUIRED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Customer Super Admin accounts cannot initiate self-service MFA recovery; operator-assisted identity verification is mandatory (MFA-T-07, D-037).",
        { traceId },
      );
    }

    const recoveryCase = await this.prisma.$transaction(async (tx: any) => {
      let supportTicketId: string | null = null;
      if (dto.supportCaseId && isValidUuid(dto.supportCaseId)) {
        const existingTicket = await tx.supportTicket.findUnique({
          where: { id: dto.supportCaseId },
        });
        const existingCase = existingTicket
          ? await tx.recoveryCase.findUnique({
              where: { supportTicketId: existingTicket.id },
            })
          : null;
        if (
          existingTicket &&
          existingTicket.tenantId === organization.tenantId &&
          !existingCase
        ) {
          supportTicketId = existingTicket.id;
        }
      }

      if (!supportTicketId) {
        const createdTicket = await tx.supportTicket.create({
          data: {
            tenantId: organization.tenantId,
            createdByUserId: user.id,
            category: "ACCOUNT_RECOVERY",
            priority: "HIGH",
            status: "OPEN",
            subject: "Customer MFA / Account Recovery Request",
            description: reason,
            createdAt: now,
          },
        });
        supportTicketId = createdTicket.id;
      }

      const createdCase = await tx.recoveryCase.create({
        data: {
          supportTicketId,
          targetUserId: user.id,
          targetPlatformOperatorId: null,
          verificationMethod: "SUPPORT_WORKFLOW_D037",
          verificationStatus: "PENDING",
          caseStatus: "PENDING_APPROVAL",
          openedAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: organization.tenantId,
          organizationId: organization.id,
          action: "auth.customer.recovery.initiated",
          resourceType: "RecoveryCase",
          resourceId: createdCase.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            supportTicketId,
            status: "PENDING_APPROVAL",
          },
        },
        tx,
      );

      return createdCase;
    });

    return {
      recoveryCaseId: recoveryCase.id,
      status: "PENDING_APPROVAL",
      expiresAt: expiresAt.toISOString(),
      requiresOperatorOrSuperAdminApproval: true,
    };
  }

  /**
   * Issues a 30-minute single-use `RecoveryAction` token after identity verification
   * and authorized approval (`D-037`, `MFA-T-07`):
   * - Customer `SUPER_ADMIN` targets require `PLATFORM_SUPER_ADMIN` approval (never self/customer).
   * - Customer `ADMIN` / `TEAM_LEADER` / `MEMBER` targets require a distinct same-org
   *   customer `SUPER_ADMIN` or `PLATFORM_SUPER_ADMIN` approver.
   */
  public async approveAndIssueCustomerRecoveryToken(params: {
    readonly approver:
      | ResolvedCustomerActorContext
      | ResolvedPlatformActorContext;
    readonly targetUserId: string;
    readonly recoveryCaseId?: string;
    readonly reason?: string;
    readonly correlationId?: string;
    readonly now?: Date;
  }): Promise<{
    readonly status: AccountRecoveryStatusResponseDto;
    readonly rawRecoveryToken: string;
  }> {
    const now = params.now ?? new Date();
    const traceId = resolveCorrelationUuid(params.correlationId);

    const targetUser = await this.prisma.user.findUnique({
      where: { id: params.targetUserId },
    });
    if (!targetUser) {
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Target customer user does not exist.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: targetUser.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Target customer organization does not exist.",
        { traceId },
      );
    }

    const targetRoles = await this.prisma.roleAssignment.findMany({
      where: { userId: targetUser.id, status: "ACTIVE" },
    });
    const targetIsSuperAdmin = targetRoles.some(
      (ra: any) => ra.role === "SUPER_ADMIN",
    );

    if (params.approver.domain === "CUSTOMER") {
      if (params.approver.role !== "SUPER_ADMIN") {
        throw new AuthHttpException(
          "RECOVERY_APPROVAL_REQUIRED",
          "Only SUPER_ADMIN or PLATFORM_SUPER_ADMIN may approve customer account recovery (D-037).",
          { traceId },
        );
      }
      if (params.approver.organizationId !== organization.id) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "Cannot approve recovery for a user in another organization.",
          { traceId },
        );
      }
      if (targetIsSuperAdmin || params.approver.actorId === targetUser.id) {
        throw new AuthHttpException(
          "RECOVERY_APPROVAL_REQUIRED",
          "Super Admin recovery requires operator-assisted PLATFORM_SUPER_ADMIN approval and cannot be self-approved (MFA-T-07).",
          { traceId },
        );
      }
    } else {
      if (params.approver.role !== "PLATFORM_SUPER_ADMIN") {
        throw new AuthHttpException(
          "RECOVERY_APPROVAL_REQUIRED",
          "Only PLATFORM_SUPER_ADMIN may issue operator-approved recovery actions (D-037).",
          { traceId },
        );
      }
    }

    const { rawToken, tokenHash } = generateOpaqueWorkflowToken("rec_");
    const expiresAt = new Date(
      now.getTime() + RECOVERY_ACTION_TTL_MINUTES * 60 * 1000,
    );

    const recoveryCase = await this.prisma.$transaction(async (tx: any) => {
      let existingCase = params.recoveryCaseId
        ? await tx.recoveryCase.findUnique({
            where: { id: params.recoveryCaseId },
          })
        : null;

      if (!existingCase) {
        const ticket = await tx.supportTicket.create({
          data: {
            tenantId: organization.tenantId,
            createdByUserId: targetUser.id,
            assignedToOperatorId:
              params.approver.domain === "PLATFORM"
                ? params.approver.actorId
                : null,
            category: "ACCOUNT_RECOVERY",
            priority: "HIGH",
            status: "OPEN",
            subject: "Verified Account MFA Recovery",
            description: params.reason ?? "Verified D-037 MFA recovery",
            createdAt: now,
          },
        });
        existingCase = await tx.recoveryCase.create({
          data: {
            supportTicketId: ticket.id,
            targetUserId: targetUser.id,
            targetPlatformOperatorId: null,
            verifiedByOperatorId:
              params.approver.domain === "PLATFORM"
                ? params.approver.actorId
                : null,
            approvedByCustomerSuperAdminUserId:
              params.approver.domain === "CUSTOMER"
                ? params.approver.actorId
                : null,
            approvedByPlatformOperatorId:
              params.approver.domain === "PLATFORM"
                ? params.approver.actorId
                : null,
            verificationMethod:
              params.approver.domain === "PLATFORM"
                ? "OPERATOR_VERIFIED_D037"
                : "CUSTOMER_SUPER_ADMIN_VERIFIED_D037",
            verifiedAt: now,
            verificationStatus: "VERIFIED",
            caseStatus: "APPROVED_TOKEN_ISSUED",
            openedAt: now,
          },
        });
      } else {
        if (existingCase.targetUserId !== targetUser.id) {
          throw new AuthHttpException(
            "SCOPE_DENIED",
            "RecoveryCase does not match target customer user.",
            { traceId },
          );
        }
        existingCase = await tx.recoveryCase.update({
          where: { id: existingCase.id },
          data: {
            verifiedByOperatorId:
              params.approver.domain === "PLATFORM"
                ? params.approver.actorId
                : existingCase.verifiedByOperatorId,
            approvedByCustomerSuperAdminUserId:
              params.approver.domain === "CUSTOMER"
                ? params.approver.actorId
                : existingCase.approvedByCustomerSuperAdminUserId,
            approvedByPlatformOperatorId:
              params.approver.domain === "PLATFORM"
                ? params.approver.actorId
                : existingCase.approvedByPlatformOperatorId,
            verifiedAt: now,
            verificationStatus: "VERIFIED",
            caseStatus: "APPROVED_TOKEN_ISSUED",
          },
        });
      }

      await tx.recoveryAction.updateMany({
        where: { recoveryCaseId: existingCase.id, usedAt: null },
        data: { status: "SUPERSEDED" },
      });

      await tx.recoveryAction.create({
        data: {
          recoveryCaseId: existingCase.id,
          actionTokenHash: tokenHash,
          issuedAt: now,
          expiresAt,
          status: "ISSUED",
        },
      });

      if (params.approver.domain === "CUSTOMER") {
        await this.audit.record(
          {
            actorDomain: "CUSTOMER",
            actorUserId: params.approver.actorId,
            tenantId: organization.tenantId,
            organizationId: organization.id,
            action: "auth.customer.recovery.approved",
            resourceType: "RecoveryCase",
            resourceId: existingCase.id,
            outcome: "SUCCESS",
            correlationId: traceId,
            metadata: {
              targetUserId: targetUser.id,
              expiresAt: expiresAt.toISOString(),
            },
          },
          tx,
        );
      } else {
        await this.audit.record(
          {
            actorDomain: "PLATFORM",
            actorPlatformOperatorId: params.approver.actorId,
            tenantId: organization.tenantId,
            organizationId: organization.id,
            action: "auth.customer.recovery.operator_approved",
            resourceType: "RecoveryCase",
            resourceId: existingCase.id,
            outcome: "SUCCESS",
            correlationId: traceId,
            metadata: {
              targetUserId: targetUser.id,
              expiresAt: expiresAt.toISOString(),
            },
          },
          tx,
        );
      }

      return existingCase;
    });

    this.outbox.enqueue({
      kind: "CUSTOMER_RECOVERY",
      referenceId: recoveryCase.id,
      recipientEmail: targetUser.email,
      rawToken,
      expiresAt: expiresAt.toISOString(),
    });

    return {
      status: {
        recoveryCaseId: recoveryCase.id,
        status: "APPROVED_TOKEN_ISSUED",
        expiresAt: expiresAt.toISOString(),
        requiresOperatorOrSuperAdminApproval: false,
      },
      rawRecoveryToken: rawToken,
    };
  }

  public async redeemRecovery(
    dto: RedeemAccountRecoveryRequestDto,
    options: { readonly correlationId?: string; readonly clientKey?: string; readonly now?: Date } = {},
  ): Promise<AuthLoginResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const rateKey = options.clientKey ?? "customer-recovery-redeem";

    this.rateLimiter.assertAllowed(
      "customer:recovery",
      rateKey,
      traceId,
      now.getTime(),
    );

    if (
      typeof dto?.recoveryToken !== "string" ||
      dto.recoveryToken.trim().length < 16
    ) {
      this.rateLimiter.recordFailure("customer:recovery", rateKey, now.getTime());
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Invalid or expired recovery token (D-037).",
        { traceId },
      );
    }

    const actionTokenHash = hashOpaqueToken(dto.recoveryToken.trim());
    const action = await this.prisma.recoveryAction.findUnique({
      where: { actionTokenHash },
    });

    if (
      !action ||
      action.usedAt !== null ||
      action.status !== "ISSUED" ||
      new Date(action.expiresAt).getTime() <= now.getTime()
    ) {
      this.rateLimiter.recordFailure("customer:recovery", rateKey, now.getTime());
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.customer.recovery",
        action: "auth.customer.recovery.redeem_denied",
        resourceType: "RecoveryAction",
        resourceId: action?.id ?? NIL_UUID,
        outcome: "DENIED",
        reason: "RECOVERY_TOKEN_INVALID_EXPIRED_OR_USED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Recovery token is invalid, expired (>30m), or has already been used (D-037).",
        { traceId },
      );
    }

    const recoveryCase = await this.prisma.recoveryCase.findUnique({
      where: { id: action.recoveryCaseId },
    });

    if (!recoveryCase || !recoveryCase.targetUserId) {
      if (recoveryCase?.targetPlatformOperatorId) {
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Platform operator recovery token cannot be redeemed on customer recovery endpoint.",
          { traceId },
        );
      }
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Recovery case could not be resolved.",
        { traceId },
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: recoveryCase.targetUserId },
    });
    if (!user || user.deactivatedAt !== null || user.accountStatus === "DEACTIVATED") {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Customer account is deactivated.",
        { traceId },
      );
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
    });
    if (!organization) {
      throw new AuthHttpException(
        "PERMISSION_DENIED",
        "Customer organization context not found.",
        { traceId },
      );
    }

    const roleAssignments = await this.prisma.roleAssignment.findMany({
      where: { userId: user.id, status: "ACTIVE" },
    });
    const isSuperAdmin = roleAssignments.some(
      (ra: any) => ra.role === "SUPER_ADMIN",
    );

    if (recoveryCase.verificationStatus !== "VERIFIED") {
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Recovery case identity verification is incomplete (D-037).",
        { traceId },
      );
    }

    if (isSuperAdmin && !recoveryCase.approvedByPlatformOperatorId) {
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Customer Super Admin recovery requires PLATFORM_SUPER_ADMIN operator approval (MFA-T-07).",
        { traceId },
      );
    }

    if (
      !isSuperAdmin &&
      !recoveryCase.approvedByPlatformOperatorId &&
      (!recoveryCase.approvedByCustomerSuperAdminUserId ||
        recoveryCase.approvedByCustomerSuperAdminUserId === user.id)
    ) {
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Recovery case lacks authorized Super Admin or Platform Operator approval (D-037).",
        { traceId },
      );
    }

    let nextPasswordHash: string | undefined;
    if (dto.newPassword !== undefined) {
      assertStrongPassword(dto.newPassword, traceId);
      nextPasswordHash = hashPassword(dto.newPassword);
    }

    await this.prisma.$transaction(async (tx: any) => {
      const claimed = await tx.recoveryAction.updateMany({
        where: { id: action.id, usedAt: null, status: "ISSUED" },
        data: { usedAt: now, status: "REDEEMED" },
      });
      if (claimed.count !== 1) {
        throw new AuthHttpException(
          "RECOVERY_EXPIRED_OR_USED",
          "Recovery token has already been redeemed (D-037).",
          { traceId },
        );
      }

      await tx.recoveryCase.update({
        where: { id: recoveryCase.id },
        data: { caseStatus: "REDEEMED", closedAt: now },
      });

      await tx.customerMFAFactor.updateMany({
        where: { userId: user.id },
        data: { status: "REVOKED" },
      });

      await tx.customerMFARecoveryCode.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.customerAuthSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.user.update({
        where: { id: user.id },
        data: {
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "RECOVERY_REQUIRED",
        },
      });

      await this.audit.record(
        {
          actorDomain: "CUSTOMER",
          actorUserId: user.id,
          tenantId: organization.tenantId,
          organizationId: organization.id,
          action: "auth.customer.recovery.redeemed",
          resourceType: "RecoveryCase",
          resourceId: recoveryCase.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            passwordUpdated: Boolean(nextPasswordHash),
            nextStep: "MFA_ENROLL",
          },
        },
        tx,
      );
    });

    clearTotpReplayStateForActor("CUSTOMER", user.id);
    this.rateLimiter.reset("customer:recovery", rateKey);

    const challenge = issuePreMfaChallengeToken({
      domain: "CUSTOMER",
      actorId: user.id,
      purpose: "MFA_ENROLL",
      nowMs: now.getTime(),
    });

    return {
      actorDomain: "CUSTOMER",
      nextStep: "MFA_ENROLL",
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }
}
