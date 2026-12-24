import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  AccountRecoveryStatusResponseDto,
  ApprovePlatformRecoveryRequestDto,
  AuthLoginResponseDto,
  BootstrapResponseDto,
  canPlatformRoleInviteTarget,
  CreatePlatformInvitationRequestDto,
  InitiateAccountRecoveryRequestDto,
  INVITATION_TTL_HOURS,
  InvitationCreatedResponseDto,
  ListPlatformRecoveryCasesResponseDto,
  LogoutResponseDto,
  MfaChallengeRequestDto,
  MfaChallengeResponseDto,
  MfaEnrollRequestDto,
  MfaEnrollResponseDto,
  MfaVerifyEnrollmentRequestDto,
  MfaVerifyEnrollmentResponseDto,
  PlatformBootstrapRequestDto,
  PlatformLoginRequestDto,
  PlatformRole,
  PlatformSessionResponseDto,
  RECOVERY_ACTION_TTL_MINUTES,
  RedeemAccountRecoveryRequestDto,
  RedeemInvitationRequestDto,
  RedeemInvitationResponseDto,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";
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
import type { IssuedSessionResult } from "./customer-auth.service";
import {
  buildOtpAuthUri,
  clearTotpReplayStateForActor,
  generateTotpSecret,
  verifyTotpCode,
} from "./totp.util";

const DUMMY_OPERATOR_PASSWORD_HASH = hashPassword("NuweraaPlatformDummyGuard!2026");
const DEV_FALLBACK_PLATFORM_BOOTSTRAP_SECRET =
  "nuweraa-dev-platform-bootstrap-secret-v1.7";
const PLATFORM_GOVERNANCE_ANCHOR_TENANT_CODE = "nwr-plat-gov-anchor";

@Injectable()
export class PlatformAuthService {
  private readonly rateLimiter: SlidingWindowRateLimiter =
    defaultAuthRateLimiter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuthAuditService,
    private readonly outbox: AuthOutboxService,
  ) {}

  private resolvePlatformBootstrapSecret(): string | null {
    const configured = process.env.NUWERAA_PLATFORM_BOOTSTRAP_SECRET?.trim();
    if (configured && configured.length > 0) {
      return configured;
    }
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    return DEV_FALLBACK_PLATFORM_BOOTSTRAP_SECRET;
  }

  private isPlatformBootstrapExpired(now: Date): boolean {
    const rawExp = process.env.NUWERAA_PLATFORM_BOOTSTRAP_EXPIRES_AT?.trim();
    if (!rawExp) {
      return false;
    }
    const parsed = Date.parse(rawExp);
    return !Number.isFinite(parsed) || parsed <= now.getTime();
  }

  /* ------------------------------------------------------------------------ */
  /* 1. One-Time Non-Public Platform Super Admin Bootstrap (`DEMO_03`)        */
  /* ------------------------------------------------------------------------ */

  public async bootstrap(
    dto: PlatformBootstrapRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<BootstrapResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase();
    const displayName = dto?.fullName?.trim();

    if (!normalizedEmail || !displayName || !dto?.bootstrapSecret) {
      throw new AuthHttpException(
        "BOOTSTRAP_TOKEN_INVALID",
        "Platform bootstrap request is missing required fields.",
        { traceId },
      );
    }

    const expectedSecret = this.resolvePlatformBootstrapSecret();
    if (
      !expectedSecret ||
      this.isPlatformBootstrapExpired(now) ||
      !verifySecretConstantTime(dto.bootstrapSecret, expectedSecret)
    ) {
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.platform.bootstrap",
        action: "auth.platform.bootstrap.denied",
        resourceType: "PlatformOperator",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "BOOTSTRAP_TOKEN_INVALID_OR_EXPIRED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "BOOTSTRAP_TOKEN_INVALID",
        "Invalid or expired platform bootstrap secret.",
        { traceId },
      );
    }

    const existingCount = await this.prisma.platformOperator.count();
    if (existingCount > 0) {
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.platform.bootstrap",
        action: "auth.platform.bootstrap.replay_blocked",
        resourceType: "PlatformOperator",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "BOOTSTRAP_ALREADY_COMPLETED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "BOOTSTRAP_ALREADY_COMPLETED",
        "Initial PLATFORM_SUPER_ADMIN bootstrap has already been completed (MFA-T-01).",
        { traceId },
      );
    }

    assertStrongPassword(dto.password, traceId);
    const passwordHash = hashPassword(dto.password);

    const operator = await this.prisma.$transaction(async (tx: any) => {
      const countInsideTx = await tx.platformOperator.count();
      if (countInsideTx > 0) {
        throw new AuthHttpException(
          "BOOTSTRAP_ALREADY_COMPLETED",
          "Initial PLATFORM_SUPER_ADMIN bootstrap has already been completed (MFA-T-01).",
          { traceId },
        );
      }

      const created = await tx.platformOperator.create({
        data: {
          displayName,
          email: normalizedEmail,
          passwordHash,
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "NOT_ENROLLED",
          createdAt: now,
        },
      });

      const assignment = await tx.platformRoleAssignment.create({
        data: {
          platformOperatorId: created.id,
          role: "PLATFORM_SUPER_ADMIN",
          status: "ACTIVE",
          effectiveFrom: now,
        },
      });

      await tx.platformRoleAssignmentScope.create({
        data: {
          platformRoleAssignmentId: assignment.id,
          scopeType: "PLATFORM",
          tenantId: null,
          createdAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: created.id,
          action: "auth.platform.bootstrap.completed",
          resourceType: "PlatformOperator",
          resourceId: created.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            role: "PLATFORM_SUPER_ADMIN",
            scopeType: "PLATFORM",
            accountState: "MFA_ENROLLMENT_PENDING",
          },
        },
        tx,
      );

      return created;
    });

    const challenge = issuePreMfaChallengeToken({
      domain: "PLATFORM",
      actorId: operator.id,
      purpose: "MFA_ENROLL",
      nowMs: now.getTime(),
    });

    return {
      actorDomain: "PLATFORM",
      actorId: operator.id,
      accountState: "MFA_ENROLLMENT_PENDING",
      nextStep: "MFA_ENROLL",
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 2. Platform Operator Password Sign-In (Strictly Rejects Customer Users)  */
  /* ------------------------------------------------------------------------ */

  public async login(
    dto: PlatformLoginRequestDto,
    options: { readonly correlationId?: string; readonly clientKey?: string; readonly now?: Date } = {},
  ): Promise<AuthLoginResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase() ?? "";
    const rateKey = `${normalizedEmail}|${options.clientKey ?? "default"}`;

    this.rateLimiter.assertAllowed(
      "platform:login",
      rateKey,
      traceId,
      now.getTime(),
    );

    if (!normalizedEmail || typeof dto?.password !== "string" || !dto.password) {
      this.rateLimiter.recordFailure("platform:login", rateKey, now.getTime());
      throw new AuthHttpException(
        "INVALID_CREDENTIALS",
        "Invalid platform operator email or password.",
        { traceId },
      );
    }

    // Strictly query PlatformOperator table only — never customer User records
    const operator = await this.prisma.platformOperator.findUnique({
      where: { email: normalizedEmail },
    });

    if (!operator) {
      verifyPassword(dto.password, DUMMY_OPERATOR_PASSWORD_HASH);
      this.rateLimiter.recordFailure("platform:login", rateKey, now.getTime());
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.platform.login",
        action: "auth.platform.login.failed",
        resourceType: "PlatformOperator",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "INVALID_CREDENTIALS",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "INVALID_CREDENTIALS",
        "Invalid platform operator email or password.",
        { traceId },
      );
    }

    if (!verifyPassword(dto.password, operator.passwordHash)) {
      this.rateLimiter.recordFailure("platform:login", rateKey, now.getTime());
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: operator.id,
        action: "auth.platform.login.failed",
        resourceType: "PlatformOperator",
        resourceId: operator.id,
        outcome: "DENIED",
        reason: "INVALID_CREDENTIALS",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "INVALID_CREDENTIALS",
        "Invalid platform operator email or password.",
        { traceId },
      );
    }

    if (
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: operator.id,
        action: "auth.platform.login.denied",
        resourceType: "PlatformOperator",
        resourceId: operator.id,
        outcome: "DENIED",
        reason: "ACCOUNT_DEACTIVATED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Platform operator account is deactivated.",
        { traceId },
      );
    }

    if (operator.accountStatus === "LOCKED") {
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: operator.id,
        action: "auth.platform.login.denied",
        resourceType: "PlatformOperator",
        resourceId: operator.id,
        outcome: "DENIED",
        reason: "ACCOUNT_LOCKED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "ACCOUNT_LOCKED",
        "Platform operator account is locked.",
        { traceId },
      );
    }

    this.rateLimiter.reset("platform:login", rateKey);

    const verifiedFactor = await this.prisma.platformMFAFactor.findFirst({
      where: { platformOperatorId: operator.id, status: "VERIFIED" },
    });

    const nextStep: "MFA_ENROLL" | "MFA_CHALLENGE" =
      operator.mfaStatus === "VERIFIED" && verifiedFactor !== null
        ? "MFA_CHALLENGE"
        : "MFA_ENROLL";

    const challenge = issuePreMfaChallengeToken({
      domain: "PLATFORM",
      actorId: operator.id,
      purpose: nextStep,
      nowMs: now.getTime(),
    });

    await this.audit.record({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: operator.id,
      action: "auth.platform.login.password_verified",
      resourceType: "PlatformOperator",
      resourceId: operator.id,
      outcome: "SUCCESS",
      correlationId: traceId,
      metadata: { nextStep },
    });

    return {
      actorDomain: "PLATFORM",
      nextStep,
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 3. Platform Operator Mandatory TOTP Enrollment & Verification            */
  /* ------------------------------------------------------------------------ */

  public async enrollMfa(
    dto: MfaEnrollRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<MfaEnrollResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    const claims = verifyPreMfaChallengeToken(
      dto?.challengeToken,
      "PLATFORM",
      "MFA_ENROLL",
      { consume: false, nowMs: now.getTime(), traceId },
    );

    const operator = await this.prisma.platformOperator.findUnique({
      where: { id: claims.actorId },
    });
    if (
      !operator ||
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Platform operator account is not eligible for MFA enrollment.",
        { traceId },
      );
    }

    const existingVerified = await this.prisma.platformMFAFactor.findFirst({
      where: { platformOperatorId: operator.id, status: "VERIFIED" },
    });
    if (operator.mfaStatus === "VERIFIED" && existingVerified) {
      throw new AuthHttpException(
        "MFA_CHALLENGE_REQUIRED",
        "Platform operator TOTP MFA is already enrolled; complete second-factor challenge.",
        { traceId },
      );
    }

    const base32Secret = generateTotpSecret();
    const encryptedSecret = encryptTotpSecret(base32Secret);
    const otpauthUri = buildOtpAuthUri({
      issuer: "NUWERAA-CONTROL",
      accountName: operator.email,
      secret: base32Secret,
    });

    const factor = await this.prisma.$transaction(async (tx: any) => {
      await tx.platformMFAFactor.updateMany({
        where: { platformOperatorId: operator.id, status: "PENDING" },
        data: { status: "REVOKED" },
      });

      const createdFactor = await tx.platformMFAFactor.create({
        data: {
          platformOperatorId: operator.id,
          factorType: "TOTP",
          encryptedSecret,
          status: "PENDING",
        },
      });

      await tx.platformOperator.update({
        where: { id: operator.id },
        data: {
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "PENDING_VERIFICATION",
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.id,
          action: "auth.platform.mfa.enrollment_started",
          resourceType: "PlatformMFAFactor",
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
      "PLATFORM",
      "MFA_ENROLL",
      { consume: false, nowMs: now.getTime(), traceId },
    );

    this.rateLimiter.assertAllowed(
      "platform:totp",
      claims.actorId,
      traceId,
      now.getTime(),
    );

    if (!isValidUuid(dto?.enrollmentId)) {
      this.rateLimiter.recordFailure(
        "platform:totp",
        claims.actorId,
        now.getTime(),
      );
      throw new AuthHttpException(
        "MFA_CODE_INVALID",
        "Invalid platform MFA enrollment identifier.",
        { traceId },
      );
    }

    const operator = await this.prisma.platformOperator.findUnique({
      where: { id: claims.actorId },
    });
    if (
      !operator ||
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Platform operator account is deactivated.",
        { traceId },
      );
    }

    const factor = await this.prisma.platformMFAFactor.findUnique({
      where: { id: dto.enrollmentId },
    });
    if (
      !factor ||
      factor.platformOperatorId !== operator.id ||
      factor.status !== "PENDING"
    ) {
      this.rateLimiter.recordFailure(
        "platform:totp",
        claims.actorId,
        now.getTime(),
      );
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: operator.id,
        action: "auth.platform.mfa.verify_failed",
        resourceType: "PlatformMFAFactor",
        resourceId: factor?.id ?? NIL_UUID,
        outcome: "DENIED",
        reason: "ENROLLMENT_NOT_PENDING",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "MFA_CODE_INVALID",
        "Platform MFA enrollment factor is invalid or no longer pending.",
        { traceId },
      );
    }

    const base32Secret = decryptTotpSecret(factor.encryptedSecret);
    const verification = verifyTotpCode({
      actorDomain: "PLATFORM",
      actorId: operator.id,
      base32Secret,
      code: dto.totpCode,
      nowMs: now.getTime(),
    });

    if (!verification.valid) {
      this.rateLimiter.recordFailure(
        "platform:totp",
        claims.actorId,
        now.getTime(),
      );
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: operator.id,
        action: "auth.platform.mfa.verify_failed",
        resourceType: "PlatformMFAFactor",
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
    this.rateLimiter.reset("platform:totp", claims.actorId);

    const { plaintextCodes, codeHashes } = generateRecoveryCodes();
    const { rawToken, tokenHash } = generateOpaqueSessionToken("PLATFORM");
    const sessionExpiresAt = new Date(now.getTime() + DEFAULT_SESSION_TTL_MS);

    await this.prisma.$transaction(
      async (tx: any) => {
        await tx.platformMFAFactor.updateMany({
          where: { platformOperatorId: operator.id, NOT: { id: factor.id } },
          data: { status: "REVOKED" },
        });

        await tx.platformMFAFactor.update({
          where: { id: factor.id },
          data: {
            status: "VERIFIED",
            enrolledAt: now,
            lastVerifiedAt: now,
          },
        });

        await tx.platformMFARecoveryCode.updateMany({
          where: { platformOperatorId: operator.id, usedAt: null },
          data: { usedAt: now },
        });

        await tx.platformMFARecoveryCode.createMany({
          data: codeHashes.map((codeHash) => ({
            platformOperatorId: operator.id,
            codeHash,
            issuedAt: now,
          })),
        });

        await tx.platformOperator.update({
          where: { id: operator.id },
          data: {
            accountStatus: "ACTIVE",
            mfaStatus: "VERIFIED",
          },
        });

        const session = await tx.platformAuthSession.create({
          data: {
            platformOperatorId: operator.id,
            sessionTokenHash: tokenHash,
            createdAt: now,
            expiresAt: sessionExpiresAt,
            mfaVerifiedAt: now,
            lastSeenAt: now,
          },
        });

        await this.audit.record(
          {
            actorDomain: "PLATFORM",
            actorPlatformOperatorId: operator.id,
            action: "auth.platform.mfa.verified",
            resourceType: "PlatformMFAFactor",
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
        actorDomain: "PLATFORM",
        mfaVerified: true,
        recoveryCodes: plaintextCodes,
        sessionExpiresAt: sessionExpiresAt.toISOString(),
      },
      rawSessionToken: rawToken,
      sessionExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Platform Second-Factor Challenge (TOTP or Single-Use Recovery Code)   */
  /* ------------------------------------------------------------------------ */

  public async completeMfaChallenge(
    dto: MfaChallengeRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<IssuedSessionResult<MfaChallengeResponseDto>> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    const claims = verifyPreMfaChallengeToken(
      dto?.challengeToken,
      "PLATFORM",
      "MFA_CHALLENGE",
      { consume: false, nowMs: now.getTime(), traceId },
    );

    this.rateLimiter.assertAllowed(
      "platform:totp",
      claims.actorId,
      traceId,
      now.getTime(),
    );

    const operator = await this.prisma.platformOperator.findUnique({
      where: { id: claims.actorId },
    });
    if (
      !operator ||
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Platform operator account is deactivated.",
        { traceId },
      );
    }
    if (operator.accountStatus === "LOCKED") {
      throw new AuthHttpException(
        "ACCOUNT_LOCKED",
        "Platform operator account is locked.",
        { traceId },
      );
    }

    const hasTotp =
      typeof dto?.totpCode === "string" && dto.totpCode.trim().length > 0;
    const hasRecovery =
      typeof dto?.recoveryCode === "string" &&
      dto.recoveryCode.trim().length > 0;

    if (!hasTotp && !hasRecovery) {
      this.rateLimiter.recordFailure(
        "platform:totp",
        claims.actorId,
        now.getTime(),
      );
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
      const factor = await this.prisma.platformMFAFactor.findFirst({
        where: { platformOperatorId: operator.id, status: "VERIFIED" },
      });
      if (!factor) {
        throw new AuthHttpException(
          "MFA_ENROLLMENT_REQUIRED",
          "No verified TOTP factor exists for this platform operator.",
          { traceId },
        );
      }

      const base32Secret = decryptTotpSecret(factor.encryptedSecret);
      const verification = verifyTotpCode({
        actorDomain: "PLATFORM",
        actorId: operator.id,
        base32Secret,
        code: dto.totpCode!,
        nowMs: now.getTime(),
      });
      if (!verification.valid) {
        this.rateLimiter.recordFailure(
          "platform:totp",
          claims.actorId,
          now.getTime(),
        );
        await this.audit.record({
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.id,
          action: "auth.platform.mfa.challenge_failed",
          resourceType: "PlatformMFAFactor",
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
      const allCodes = await this.prisma.platformMFARecoveryCode.findMany({
        where: { platformOperatorId: operator.id },
      });
      const matchingUnused = allCodes.find(
        (rc: any) =>
          rc.usedAt === null &&
          verifySecretConstantTime(rc.codeHash, candidateHash),
      );
      if (!matchingUnused) {
        this.rateLimiter.recordFailure(
          "platform:totp",
          claims.actorId,
          now.getTime(),
        );
        await this.audit.record({
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.id,
          action: "auth.platform.mfa.recovery_code_denied",
          resourceType: "PlatformOperator",
          resourceId: operator.id,
          outcome: "DENIED",
          reason: "RECOVERY_CODE_INVALID_OR_ALREADY_USED",
          correlationId: traceId,
        });
        throw new AuthHttpException(
          "MFA_CODE_INVALID",
          "Invalid or already consumed platform recovery code (MFA-T-06).",
          { traceId },
        );
      }
      usedRecoveryCode = true;
      matchedRecoveryCodeId = matchingUnused.id;
    }

    consumePreMfaChallengeJti(claims.jti, claims.exp);
    this.rateLimiter.reset("platform:totp", claims.actorId);

    const { rawToken, tokenHash } = generateOpaqueSessionToken("PLATFORM");
    const sessionExpiresAt = new Date(now.getTime() + DEFAULT_SESSION_TTL_MS);

    await this.prisma.$transaction(async (tx: any) => {
      if (usedRecoveryCode && matchedRecoveryCodeId) {
        const updated = await tx.platformMFARecoveryCode.updateMany({
          where: { id: matchedRecoveryCodeId, usedAt: null },
          data: { usedAt: now },
        });
        if (updated.count !== 1) {
          throw new AuthHttpException(
            "MFA_CODE_INVALID",
            "Platform recovery code was already consumed (MFA-T-06).",
            { traceId },
          );
        }
      } else if (verifiedFactorId) {
        await tx.platformMFAFactor.update({
          where: { id: verifiedFactorId },
          data: { lastVerifiedAt: now },
        });
      }

      const session = await tx.platformAuthSession.create({
        data: {
          platformOperatorId: operator.id,
          sessionTokenHash: tokenHash,
          createdAt: now,
          expiresAt: sessionExpiresAt,
          mfaVerifiedAt: now,
          lastSeenAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.id,
          action: "auth.platform.mfa.challenge_succeeded",
          resourceType: "PlatformAuthSession",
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
        actorDomain: "PLATFORM",
        mfaVerified: true,
        usedRecoveryCode,
        sessionExpiresAt: sessionExpiresAt.toISOString(),
      },
      rawSessionToken: rawToken,
      sessionExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 5. Platform Operator Session & Logout Revocation                         */
  /* ------------------------------------------------------------------------ */

  public getSession(
    actor: ResolvedPlatformActorContext,
    sessionExpiresAt: string,
  ): PlatformSessionResponseDto {
    return {
      authenticated: true,
      actor,
      sessionExpiresAt,
    };
  }

  public async logout(
    actor: ResolvedPlatformActorContext,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<LogoutResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);

    if (actor.sessionId) {
      await this.prisma.platformAuthSession.updateMany?.({
        where: { id: actor.sessionId, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    await this.audit.record({
      actorDomain: "PLATFORM",
      actorPlatformOperatorId: actor.actorId,
      action: "auth.platform.session.revoked",
      resourceType: "PlatformAuthSession",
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
  /* 6. Platform Operator 24h Invitations (`PLATFORM_SUPER_ADMIN` only)       */
  /* ------------------------------------------------------------------------ */

  public async createInvitation(
    actor: ResolvedPlatformActorContext,
    dto: CreatePlatformInvitationRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<InvitationCreatedResponseDto> {
    const { response } = await this.issuePlatformInvitationInternal(
      actor,
      dto,
      options,
    );
    return response;
  }

  public async issuePlatformInvitationInternal(
    actor: ResolvedPlatformActorContext,
    dto: CreatePlatformInvitationRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<{
    readonly response: InvitationCreatedResponseDto;
    readonly rawInvitationToken: string;
  }> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase();

    if (!normalizedEmail || !dto?.targetRole || !dto?.scopeType) {
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Platform invitation email, targetRole, and scopeType are required.",
        { traceId },
      );
    }

    if (!canPlatformRoleInviteTarget(actor.role, dto.targetRole)) {
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: actor.actorId,
        action: "auth.platform.invitation.denied",
        resourceType: "PlatformInvitation",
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
        `Platform role ${actor.role} is prohibited from inviting platform operators.`,
        { traceId },
      );
    }

    const requestedTenantIds = Array.from(
      new Set((dto.tenantScopeIds ?? []).filter(Boolean)),
    );

    if (dto.scopeType === "TENANT") {
      if (requestedTenantIds.length === 0) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "TENANT-scoped platform operator invitations require at least one tenantScopeId.",
          { traceId },
        );
      }
      for (const tid of requestedTenantIds) {
        if (!isValidUuid(tid)) {
          throw new AuthHttpException(
            "SCOPE_DENIED",
            "Invalid tenantScopeId UUID.",
            { traceId },
          );
        }
      }
      const foundTenants = await this.prisma.tenant.findMany({
        where: { id: { in: requestedTenantIds } },
      });
      if (foundTenants.length !== requestedTenantIds.length) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "One or more tenantScopeIds do not exist.",
          { traceId },
        );
      }
    } else if (dto.scopeType === "PLATFORM") {
      if (requestedTenantIds.length > 0) {
        throw new AuthHttpException(
          "SCOPE_DENIED",
          "PLATFORM-scoped operator invitations must not specify tenantScopeIds.",
          { traceId },
        );
      }
    } else {
      throw new AuthHttpException(
        "SCOPE_DENIED",
        "Invalid platform scopeType; expected PLATFORM or TENANT.",
        { traceId },
      );
    }

    const { rawToken, tokenHash } = generateOpaqueWorkflowToken("pinv_");
    const expiresAt = new Date(
      now.getTime() + INVITATION_TTL_HOURS * 60 * 60 * 1000,
    );

    const invitation = await this.prisma.$transaction(async (tx: any) => {
      const created = await tx.platformInvitation.create({
        data: {
          invitedByOperatorId: actor.actorId,
          inviteeEmail: normalizedEmail,
          intendedRole: dto.targetRole,
          tokenHash,
          expiresAt,
          status: "PENDING",
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: actor.actorId,
          action: "auth.platform.invitation.created",
          resourceType: "PlatformInvitation",
          resourceId: created.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            targetRole: dto.targetRole,
            scopeType: dto.scopeType,
            tenantScopeIds: requestedTenantIds,
            expiresAt: expiresAt.toISOString(),
          },
        },
        tx,
      );

      return created;
    });

    this.outbox.enqueue({
      kind: "PLATFORM_INVITATION",
      referenceId: invitation.id,
      recipientEmail: normalizedEmail,
      rawToken,
      expiresAt: expiresAt.toISOString(),
    });

    return {
      response: {
        invitationId: invitation.id,
        actorDomain: "PLATFORM",
        email: normalizedEmail,
        targetRole: dto.targetRole,
        expiresAt: expiresAt.toISOString(),
      },
      rawInvitationToken: rawToken,
    };
  }

  public async redeemInvitation(
    dto: RedeemInvitationRequestDto,
    options: { readonly correlationId?: string; readonly clientKey?: string; readonly now?: Date } = {},
  ): Promise<RedeemInvitationResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const rateKey = options.clientKey ?? "platform-invite-redeem";

    this.rateLimiter.assertAllowed(
      "platform:invite-redeem",
      rateKey,
      traceId,
      now.getTime(),
    );

    if (
      typeof dto?.invitationToken !== "string" ||
      dto.invitationToken.trim().length < 16
    ) {
      this.rateLimiter.recordFailure(
        "platform:invite-redeem",
        rateKey,
        now.getTime(),
      );
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Invalid or expired platform invitation token.",
        { traceId },
      );
    }

    const tokenHash = hashOpaqueToken(dto.invitationToken.trim());
    const invitation = await this.prisma.platformInvitation.findUnique({
      where: { tokenHash },
    });

    if (
      !invitation ||
      invitation.status !== "PENDING" ||
      invitation.consumedAt !== null ||
      new Date(invitation.expiresAt).getTime() <= now.getTime()
    ) {
      this.rateLimiter.recordFailure(
        "platform:invite-redeem",
        rateKey,
        now.getTime(),
      );
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.platform.invitation",
        action: "auth.platform.invitation.redeem_denied",
        resourceType: "PlatformInvitation",
        resourceId: invitation?.id ?? NIL_UUID,
        outcome: "DENIED",
        reason: "INVITATION_INVALID_EXPIRED_OR_CONSUMED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "INVITATION_INVALID_OR_EXPIRED",
        "Platform invitation token is invalid, expired (>24h), or has already been redeemed (MFA-T-03).",
        { traceId },
      );
    }

    assertStrongPassword(dto.password, traceId);
    const passwordHash = hashPassword(dto.password);
    const normalizedEmail = invitation.inviteeEmail.trim().toLowerCase();
    const displayName =
      dto.fullName?.trim() ||
      normalizedEmail.split("@")[0] ||
      "Platform Operator";

    // Retrieve recorded scopeType & tenantScopeIds from the immutable creation AuditEvent
    const creationAudit = await this.prisma.auditEvent.findFirst({
      where: {
        resourceType: "PlatformInvitation",
        resourceId: invitation.id,
        action: "auth.platform.invitation.created",
      },
    });
    const auditMeta = (creationAudit?.metadata ?? {}) as Record<string, unknown>;
    const recordedScopeType: "PLATFORM" | "TENANT" =
      auditMeta.scopeType === "TENANT" ? "TENANT" : "PLATFORM";
    const recordedTenantIds: string[] = Array.isArray(auditMeta.tenantScopeIds)
      ? auditMeta.tenantScopeIds.filter(
          (id): id is string => typeof id === "string" && isValidUuid(id),
        )
      : [];

    const operator = await this.prisma.$transaction(async (tx: any) => {
      const claimResult = await tx.platformInvitation.updateMany({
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
          "Platform invitation token has already been redeemed.",
          { traceId },
        );
      }

      const existingOp = await tx.platformOperator.findUnique({
        where: { email: normalizedEmail },
      });
      if (existingOp) {
        throw new AuthHttpException(
          "INVITATION_INVALID_OR_EXPIRED",
          "A platform operator account already exists for this email.",
          { traceId },
        );
      }

      const createdOp = await tx.platformOperator.create({
        data: {
          displayName,
          email: normalizedEmail,
          passwordHash,
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "NOT_ENROLLED",
          createdAt: now,
        },
      });

      await tx.platformInvitation.update({
        where: { id: invitation.id },
        data: { activatedOperatorId: createdOp.id },
      });

      const assignment = await tx.platformRoleAssignment.create({
        data: {
          platformOperatorId: createdOp.id,
          assignedByOperatorId: invitation.invitedByOperatorId,
          role: invitation.intendedRole as PlatformRole,
          status: "ACTIVE",
          effectiveFrom: now,
        },
      });

      if (recordedScopeType === "TENANT" && recordedTenantIds.length > 0) {
        for (const tenantId of recordedTenantIds) {
          await tx.platformRoleAssignmentScope.create({
            data: {
              platformRoleAssignmentId: assignment.id,
              scopeType: "TENANT",
              tenantId,
              createdAt: now,
            },
          });
        }
      } else {
        await tx.platformRoleAssignmentScope.create({
          data: {
            platformRoleAssignmentId: assignment.id,
            scopeType: "PLATFORM",
            tenantId: null,
            createdAt: now,
          },
        });
      }

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: createdOp.id,
          action: "auth.platform.invitation.redeemed",
          resourceType: "PlatformInvitation",
          resourceId: invitation.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            grantedRole: invitation.intendedRole,
            scopeType:
              recordedScopeType === "TENANT" && recordedTenantIds.length > 0
                ? "TENANT"
                : "PLATFORM",
            tenantScopeIds: recordedTenantIds,
            accountState: "MFA_ENROLLMENT_PENDING",
          },
        },
        tx,
      );

      return createdOp;
    });

    this.rateLimiter.reset("platform:invite-redeem", rateKey);

    const challenge = issuePreMfaChallengeToken({
      domain: "PLATFORM",
      actorId: operator.id,
      purpose: "MFA_ENROLL",
      nowMs: now.getTime(),
    });

    return {
      actorDomain: "PLATFORM",
      actorId: operator.id,
      accountState: "MFA_ENROLLMENT_PENDING",
      nextStep: "MFA_ENROLL",
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* 7. Operator-Assisted Platform Recovery (`D-037` 30-Minute TTL)           */
  /* ------------------------------------------------------------------------ */

  private async createGovernanceRecoveryTicket(
    tx: any,
    params: {
      readonly assignedToOperatorId: string | null;
      readonly subject: string;
      readonly description: string;
      readonly now: Date;
    },
  ): Promise<string> {
    let anchorTenant = await tx.tenant.findUnique({
      where: { tenantCode: PLATFORM_GOVERNANCE_ANCHOR_TENANT_CODE },
    });
    if (!anchorTenant) {
      anchorTenant = await tx.tenant.create({
        data: {
          tenantCode: PLATFORM_GOVERNANCE_ANCHOR_TENANT_CODE,
          contactEmail: "governance-anchor@platform.nuweraa.internal",
          lifecycleState: "DEACTIVATED",
          createdAt: params.now,
          deactivatedAt: params.now,
        },
      });
    }
    let anchorOrg = await tx.organization.findUnique({
      where: { tenantId: anchorTenant.id },
    });
    if (!anchorOrg) {
      anchorOrg = await tx.organization.create({
        data: {
          tenantId: anchorTenant.id,
          name: "NUWERAA Platform Recovery Governance Anchor",
          timezone: "UTC",
          status: "INACTIVE",
          createdAt: params.now,
        },
      });
    }
    let anchorUser = await tx.user.findUnique({
      where: {
        organizationId_email: {
          organizationId: anchorOrg.id,
          email: "governance-anchor@platform.nuweraa.internal",
        },
      },
    });
    if (!anchorUser) {
      anchorUser = await tx.user.create({
        data: {
          organizationId: anchorOrg.id,
          displayName: "Platform Governance Ticket Anchor",
          email: "governance-anchor@platform.nuweraa.internal",
          passwordHash: DUMMY_OPERATOR_PASSWORD_HASH,
          accountStatus: "DEACTIVATED",
          mfaStatus: "NOT_ENROLLED",
          createdAt: params.now,
          deactivatedAt: params.now,
        },
      });
    }

    const ticket = await tx.supportTicket.create({
      data: {
        tenantId: anchorTenant.id,
        createdByUserId: anchorUser.id,
        ...(params.assignedToOperatorId
          ? { assignedToOperatorId: params.assignedToOperatorId }
          : {}),
        category: "PLATFORM_OPERATOR_RECOVERY",
        priority: "HIGH",
        status: "OPEN",
        subject: params.subject,
        description: params.description,
        createdAt: params.now,
      },
    });
    return ticket.id;
  }

  public async initiateRecovery(
    dto: InitiateAccountRecoveryRequestDto,
    options: {
      readonly correlationId?: string;
      readonly clientKey?: string;
      readonly now?: Date;
    } = {},
  ): Promise<AccountRecoveryStatusResponseDto> {
    const now = options.now ?? new Date();
    const traceId = resolveCorrelationUuid(options.correlationId);
    const normalizedEmail = dto?.email?.trim().toLowerCase() ?? "";
    const reason = dto?.reason?.trim() ?? "";
    const rateKey = `${normalizedEmail || "missing"}|${options.clientKey ?? "direct"}`;

    this.rateLimiter.assertAllowed(
      "platform:recovery:initiate",
      rateKey,
      traceId,
      now.getTime(),
    );
    this.rateLimiter.recordFailure(
      "platform:recovery:initiate",
      rateKey,
      now.getTime(),
    );

    const expiresAt = new Date(
      now.getTime() + RECOVERY_ACTION_TTL_MINUTES * 60 * 1000,
    );

    if (!normalizedEmail || reason.length < 3) {
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Platform recovery initiation requires a valid email and reason.",
        { traceId },
      );
    }

    const operator = await this.prisma.platformOperator.findUnique({
      where: { email: normalizedEmail },
    });

    if (
      !operator ||
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.platform.recovery",
        action: "auth.platform.recovery.initiate_unknown",
        resourceType: "RecoveryCase",
        resourceId: NIL_UUID,
        outcome: "DENIED",
        reason: "TARGET_OPERATOR_UNRESOLVED",
        correlationId: traceId,
      });
      return {
        recoveryCaseId: randomUUID(),
        status: "PENDING_APPROVAL",
        expiresAt: expiresAt.toISOString(),
        requiresOperatorOrSuperAdminApproval: true,
      };
    }

    const recoveryCase = await this.prisma.$transaction(async (tx: any) => {
      const supportTicketId = await this.createGovernanceRecoveryTicket(tx, {
        assignedToOperatorId: null,
        subject: "Platform Operator Recovery Request (D-037)",
        description: reason,
        now,
      });

      const createdCase = await tx.recoveryCase.create({
        data: {
          supportTicketId,
          targetUserId: null,
          targetPlatformOperatorId: operator.id,
          verifiedByOperatorId: null,
          approvedByCustomerSuperAdminUserId: null,
          approvedByPlatformOperatorId: null,
          verificationMethod: "PENDING_D037_APPROVAL",
          verifiedAt: null,
          verificationStatus: "PENDING",
          caseStatus: "PENDING_APPROVAL",
          openedAt: now,
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.id,
          action: "auth.platform.recovery.requested",
          resourceType: "RecoveryCase",
          resourceId: createdCase.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            targetPlatformOperatorId: operator.id,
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

  public async listPendingRecoveryCases(
    approver: ResolvedPlatformActorContext,
    options: { readonly correlationId?: string } = {},
  ): Promise<ListPlatformRecoveryCasesResponseDto> {
    const traceId = resolveCorrelationUuid(options.correlationId);
    if (approver.role !== "PLATFORM_SUPER_ADMIN") {
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Only PLATFORM_SUPER_ADMIN may list platform recovery requests (D-037).",
        { traceId },
      );
    }

    const cases = await this.prisma.recoveryCase.findMany({
      where: {
        targetPlatformOperatorId: { not: null },
        caseStatus: "PENDING_APPROVAL",
        verificationStatus: "PENDING",
      },
      include: {
        platformOperatorByTargetPlatformOperatorId: {
          select: {
            id: true,
            email: true,
            displayName: true,
          },
        },
      },
      orderBy: { openedAt: "desc" },
    });

    return {
      cases: cases.map((item: any) => ({
        recoveryCaseId: item.id,
        targetPlatformOperatorId: item.targetPlatformOperatorId,
        targetEmail:
          item.platformOperatorByTargetPlatformOperatorId?.email ?? "",
        targetDisplayName:
          item.platformOperatorByTargetPlatformOperatorId?.displayName ?? "",
        caseStatus: item.caseStatus,
        verificationStatus: item.verificationStatus,
        openedAt: new Date(item.openedAt).toISOString(),
      })),
    };
  }

  public async approveRecoveryCase(
    approver: ResolvedPlatformActorContext,
    dto: ApprovePlatformRecoveryRequestDto,
    options: { readonly correlationId?: string; readonly now?: Date } = {},
  ): Promise<AccountRecoveryStatusResponseDto> {
    const traceId = resolveCorrelationUuid(options.correlationId);

    if (dto?.recoveryCaseId) {
      if (!isValidUuid(dto.recoveryCaseId)) {
        throw new AuthHttpException(
          "RECOVERY_EXPIRED_OR_USED",
          "Invalid recovery case identifier.",
          { traceId },
        );
      }
      const existingCase = await this.prisma.recoveryCase.findUnique({
        where: { id: dto.recoveryCaseId },
      });
      if (
        !existingCase ||
        !existingCase.targetPlatformOperatorId ||
        existingCase.caseStatus !== "PENDING_APPROVAL" ||
        existingCase.verificationStatus !== "PENDING"
      ) {
        throw new AuthHttpException(
          "RECOVERY_EXPIRED_OR_USED",
          "Platform recovery case is invalid or no longer pending approval.",
          { traceId },
        );
      }

      const issued = await this.approveAndIssuePlatformRecoveryToken({
        approver,
        targetPlatformOperatorId: existingCase.targetPlatformOperatorId,
        recoveryCaseId: existingCase.id,
        reason: dto.reason,
        correlationId: options.correlationId,
        now: options.now,
      });
      return issued.status;
    }

    if (dto?.targetPlatformOperatorId) {
      if (!isValidUuid(dto.targetPlatformOperatorId)) {
        throw new AuthHttpException(
          "RECOVERY_EXPIRED_OR_USED",
          "Invalid target platform operator identifier.",
          { traceId },
        );
      }
      const issued = await this.approveAndIssuePlatformRecoveryToken({
        approver,
        targetPlatformOperatorId: dto.targetPlatformOperatorId,
        reason: dto.reason,
        correlationId: options.correlationId,
        now: options.now,
      });
      return issued.status;
    }

    throw new AuthHttpException(
      "RECOVERY_EXPIRED_OR_USED",
      "A pending recoveryCaseId or targetPlatformOperatorId is required.",
      { traceId },
    );
  }

  public async approveAndIssuePlatformRecoveryToken(params: {
    readonly approver: ResolvedPlatformActorContext;
    readonly targetPlatformOperatorId: string;
    readonly recoveryCaseId?: string;
    readonly supportTicketId?: string;
    readonly reason?: string;
    readonly correlationId?: string;
    readonly now?: Date;
  }): Promise<{
    readonly status: AccountRecoveryStatusResponseDto;
    readonly rawRecoveryToken: string;
  }> {
    const now = params.now ?? new Date();
    const traceId = resolveCorrelationUuid(params.correlationId);

    if (params.approver.role !== "PLATFORM_SUPER_ADMIN") {
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Only PLATFORM_SUPER_ADMIN may approve platform operator recovery (D-037).",
        { traceId },
      );
    }

    if (params.approver.actorId === params.targetPlatformOperatorId) {
      await this.audit.record({
        actorDomain: "PLATFORM",
        actorPlatformOperatorId: params.approver.actorId,
        action: "auth.platform.recovery.approve_denied",
        resourceType: "RecoveryCase",
        resourceId: params.recoveryCaseId ?? NIL_UUID,
        outcome: "DENIED",
        reason: "SELF_APPROVAL_PROHIBITED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Platform operators cannot self-approve their own MFA recovery (D-037).",
        { traceId },
      );
    }

    const targetOp = await this.prisma.platformOperator.findUnique({
      where: { id: params.targetPlatformOperatorId },
    });
    if (!targetOp) {
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Target platform operator does not exist.",
        { traceId },
      );
    }
    if (
      targetOp.deactivatedAt !== null ||
      targetOp.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Target platform operator account is deactivated.",
        { traceId },
      );
    }

    const { rawToken, tokenHash } = generateOpaqueWorkflowToken("rec_");
    const expiresAt = new Date(
      now.getTime() + RECOVERY_ACTION_TTL_MINUTES * 60 * 1000,
    );

    const recoveryCase = await this.prisma.$transaction(async (tx: any) => {
      let persistedCase: any;
      if (params.recoveryCaseId) {
        const claimed = await tx.recoveryCase.updateMany({
          where: {
            id: params.recoveryCaseId,
            targetPlatformOperatorId: targetOp.id,
            caseStatus: "PENDING_APPROVAL",
            verificationStatus: "PENDING",
          },
          data: {
            verifiedByOperatorId: params.approver.actorId,
            approvedByPlatformOperatorId: params.approver.actorId,
            verificationMethod: "PLATFORM_SUPER_ADMIN_VERIFIED_D037",
            verifiedAt: now,
            verificationStatus: "VERIFIED",
            caseStatus: "APPROVED_TOKEN_ISSUED",
          },
        });
        if (claimed.count !== 1) {
          throw new AuthHttpException(
            "RECOVERY_EXPIRED_OR_USED",
            "Platform recovery case is no longer pending approval.",
            { traceId },
          );
        }
        persistedCase = await tx.recoveryCase.findUnique({
          where: { id: params.recoveryCaseId },
        });
      } else {
        const supportTicketId =
          params.supportTicketId ??
          (await this.createGovernanceRecoveryTicket(tx, {
            assignedToOperatorId: params.approver.actorId,
            subject: "Operator-Assisted Platform MFA Recovery",
            description:
              params.reason ?? "Verified D-037 PlatformOperator MFA recovery",
            now,
          }));

        persistedCase = await tx.recoveryCase.create({
          data: {
            supportTicketId,
            targetUserId: null,
            targetPlatformOperatorId: targetOp.id,
            verifiedByOperatorId: params.approver.actorId,
            approvedByCustomerSuperAdminUserId: null,
            approvedByPlatformOperatorId: params.approver.actorId,
            verificationMethod: "PLATFORM_SUPER_ADMIN_VERIFIED_D037",
            verifiedAt: now,
            verificationStatus: "VERIFIED",
            caseStatus: "APPROVED_TOKEN_ISSUED",
            openedAt: now,
          },
        });
      }

      await tx.recoveryAction.create({
        data: {
          recoveryCaseId: persistedCase.id,
          actionTokenHash: tokenHash,
          issuedAt: now,
          expiresAt,
          status: "ISSUED",
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: params.approver.actorId,
          action: "auth.platform.recovery.approved",
          resourceType: "RecoveryCase",
          resourceId: persistedCase.id,
          outcome: "SUCCESS",
          correlationId: traceId,
          metadata: {
            targetPlatformOperatorId: targetOp.id,
            expiresAt: expiresAt.toISOString(),
          },
        },
        tx,
      );

      return persistedCase;
    });

    this.outbox.enqueue({
      kind: "PLATFORM_RECOVERY",
      referenceId: recoveryCase.id,
      recipientEmail: targetOp.email,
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
    const tokenPrefix =
      typeof dto?.recoveryToken === "string"
        ? dto.recoveryToken.trim().slice(0, 12)
        : "invalid";
    const rateKey = `${options.clientKey ?? "direct"}|${tokenPrefix}`;

    this.rateLimiter.assertAllowed(
      "platform:recovery",
      rateKey,
      traceId,
      now.getTime(),
    );

    if (
      typeof dto?.recoveryToken !== "string" ||
      dto.recoveryToken.trim().length < 16
    ) {
      this.rateLimiter.recordFailure("platform:recovery", rateKey, now.getTime());
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Invalid or expired platform recovery token (D-037).",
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
      this.rateLimiter.recordFailure("platform:recovery", rateKey, now.getTime());
      await this.audit.record({
        actorDomain: "SYSTEM",
        systemActorKey: "auth.platform.recovery",
        action: "auth.platform.recovery.redeem_denied",
        resourceType: "RecoveryAction",
        resourceId: action?.id ?? NIL_UUID,
        outcome: "DENIED",
        reason: "RECOVERY_TOKEN_INVALID_EXPIRED_OR_USED",
        correlationId: traceId,
      });
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Platform recovery token is invalid, expired (>30m), or has already been used (D-037).",
        { traceId },
      );
    }

    const recoveryCase = await this.prisma.recoveryCase.findUnique({
      where: { id: action.recoveryCaseId },
    });

    if (!recoveryCase || !recoveryCase.targetPlatformOperatorId) {
      if (recoveryCase?.targetUserId) {
        throw new AuthHttpException(
          "IDENTITY_DOMAIN_MISMATCH",
          "Customer recovery token cannot be redeemed on platform recovery endpoint.",
          { traceId },
        );
      }
      throw new AuthHttpException(
        "RECOVERY_EXPIRED_OR_USED",
        "Platform recovery case could not be resolved.",
        { traceId },
      );
    }

    if (
      recoveryCase.verificationStatus !== "VERIFIED" ||
      !recoveryCase.approvedByPlatformOperatorId ||
      recoveryCase.approvedByPlatformOperatorId ===
        recoveryCase.targetPlatformOperatorId
    ) {
      throw new AuthHttpException(
        "RECOVERY_APPROVAL_REQUIRED",
        "Platform recovery requires verified non-self PLATFORM_SUPER_ADMIN approval (D-037).",
        { traceId },
      );
    }

    const operator = await this.prisma.platformOperator.findUnique({
      where: { id: recoveryCase.targetPlatformOperatorId },
    });
    if (
      !operator ||
      operator.deactivatedAt !== null ||
      operator.accountStatus === "DEACTIVATED"
    ) {
      throw new AuthHttpException(
        "ACCOUNT_DEACTIVATED",
        "Platform operator account is deactivated.",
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
          "Platform recovery token has already been redeemed (D-037).",
          { traceId },
        );
      }

      await tx.recoveryCase.update({
        where: { id: recoveryCase.id },
        data: { caseStatus: "REDEEMED", closedAt: now },
      });

      await tx.platformMFAFactor.updateMany({
        where: { platformOperatorId: operator.id },
        data: { status: "REVOKED" },
      });

      await tx.platformMFARecoveryCode.updateMany({
        where: { platformOperatorId: operator.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.platformAuthSession.updateMany({
        where: { platformOperatorId: operator.id, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.platformOperator.update({
        where: { id: operator.id },
        data: {
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
          accountStatus: "MFA_ENROLLMENT_PENDING",
          mfaStatus: "RECOVERY_REQUIRED",
        },
      });

      await this.audit.record(
        {
          actorDomain: "PLATFORM",
          actorPlatformOperatorId: operator.id,
          action: "auth.platform.recovery.redeemed",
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

    clearTotpReplayStateForActor("PLATFORM", operator.id);
    this.rateLimiter.reset("platform:recovery", rateKey);

    const challenge = issuePreMfaChallengeToken({
      domain: "PLATFORM",
      actorId: operator.id,
      purpose: "MFA_ENROLL",
      nowMs: now.getTime(),
    });

    return {
      actorDomain: "PLATFORM",
      nextStep: "MFA_ENROLL",
      challengeToken: challenge.challengeToken,
      challengeExpiresAt: challenge.challengeExpiresAt,
    };
  }
}
