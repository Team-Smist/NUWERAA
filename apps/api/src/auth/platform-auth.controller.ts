import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type {
  AccountRecoveryStatusResponseDto,
  ApprovePlatformRecoveryRequestDto,
  AuthLoginResponseDto,
  BootstrapResponseDto,
  CreatePlatformInvitationRequestDto,
  InitiateAccountRecoveryRequestDto,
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
  PlatformSessionResponseDto,
  RedeemAccountRecoveryRequestDto,
  RedeemInvitationRequestDto,
  RedeemInvitationResponseDto,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import {
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
} from "./crypto.util";
import type { HttpResponseCookieCarrier } from "./customer-auth.controller";
import {
  AuthenticatedHttpRequest,
  CurrentPlatformActor,
  PlatformAuthenticated,
  Public,
  RequirePlatformPermission,
} from "./decorators";
import { PlatformAuthService } from "./platform-auth.service";

function writeSetCookieHeader(
  res: HttpResponseCookieCarrier | undefined,
  cookieValue: string,
): void {
  if (!res) return;
  if (typeof res.setHeader === "function") {
    res.setHeader("Set-Cookie", cookieValue);
  } else if (typeof res.header === "function") {
    res.header("Set-Cookie", cookieValue);
  }
}

@Controller("auth/platform")
export class PlatformAuthController {
  constructor(private readonly platformAuth: PlatformAuthService) {}

  @Public()
  @Post("bootstrap")
  @HttpCode(HttpStatus.CREATED)
  public async bootstrap(
    @Body() dto: PlatformBootstrapRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<BootstrapResponseDto> {
    return this.platformAuth.bootstrap(dto, { correlationId });
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  public async login(
    @Body() dto: PlatformLoginRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<AuthLoginResponseDto> {
    return this.platformAuth.login(dto, {
      correlationId,
      clientKey: forwardedFor,
    });
  }

  @Public()
  @Post("mfa/enroll")
  @HttpCode(HttpStatus.OK)
  public async enrollMfa(
    @Body() dto: MfaEnrollRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<MfaEnrollResponseDto> {
    return this.platformAuth.enrollMfa(dto, { correlationId });
  }

  @Public()
  @Post("mfa/verify")
  @HttpCode(HttpStatus.OK)
  public async verifyMfa(
    @Body() dto: MfaVerifyEnrollmentRequestDto,
    @Res({ passthrough: true }) res?: HttpResponseCookieCarrier,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<MfaVerifyEnrollmentResponseDto> {
    const result = await this.platformAuth.verifyMfaEnrollment(dto, {
      correlationId,
    });
    writeSetCookieHeader(
      res,
      buildSessionSetCookieHeader({
        domain: "PLATFORM",
        rawToken: result.rawSessionToken,
        expiresAt: result.sessionExpiresAt,
      }),
    );
    return result.dto;
  }

  @Public()
  @Post("mfa/challenge")
  @HttpCode(HttpStatus.OK)
  public async challengeMfa(
    @Body() dto: MfaChallengeRequestDto,
    @Res({ passthrough: true }) res?: HttpResponseCookieCarrier,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<MfaChallengeResponseDto> {
    const result = await this.platformAuth.completeMfaChallenge(dto, {
      correlationId,
    });
    writeSetCookieHeader(
      res,
      buildSessionSetCookieHeader({
        domain: "PLATFORM",
        rawToken: result.rawSessionToken,
        expiresAt: result.sessionExpiresAt,
      }),
    );
    return result.dto;
  }

  @PlatformAuthenticated()
  @Get("session")
  @HttpCode(HttpStatus.OK)
  public getSession(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Req() req: AuthenticatedHttpRequest,
  ): PlatformSessionResponseDto {
    return this.platformAuth.getSession(
      actor,
      req.nuweraaPlatformSessionExpiresAt ?? new Date().toISOString(),
    );
  }

  @PlatformAuthenticated()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  public async logout(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Res({ passthrough: true }) res?: HttpResponseCookieCarrier,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<LogoutResponseDto> {
    const result = await this.platformAuth.logout(actor, { correlationId });
    writeSetCookieHeader(res, buildClearSessionCookieHeader("PLATFORM"));
    return result;
  }

  @RequirePlatformPermission("ADMINISTER")
  @Post("invitations")
  @HttpCode(HttpStatus.CREATED)
  public async createInvitation(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Body() dto: CreatePlatformInvitationRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<InvitationCreatedResponseDto> {
    return this.platformAuth.createInvitation(actor, dto, { correlationId });
  }

  @Public()
  @Post("invitations/redeem")
  @HttpCode(HttpStatus.OK)
  public async redeemInvitation(
    @Body() dto: RedeemInvitationRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<RedeemInvitationResponseDto> {
    return this.platformAuth.redeemInvitation(dto, {
      correlationId,
      clientKey: forwardedFor,
    });
  }

  @Public()
  @Post("recovery/initiate")
  @HttpCode(HttpStatus.OK)
  public async initiateRecovery(
    @Body() dto: InitiateAccountRecoveryRequestDto,
    @Req() req?: { readonly ip?: string; readonly socket?: { readonly remoteAddress?: string } },
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<AccountRecoveryStatusResponseDto> {
    const clientIp = req?.ip ?? req?.socket?.remoteAddress;
    return this.platformAuth.initiateRecovery(dto, {
      correlationId,
      clientKey: clientIp,
    });
  }

  @RequirePlatformPermission("ADMINISTER")
  @Get("recovery/cases")
  @HttpCode(HttpStatus.OK)
  public async listRecoveryCases(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<ListPlatformRecoveryCasesResponseDto> {
    return this.platformAuth.listPendingRecoveryCases(actor, { correlationId });
  }

  @RequirePlatformPermission("ADMINISTER")
  @Post("recovery/approve")
  @HttpCode(HttpStatus.OK)
  public async approveRecovery(
    @CurrentPlatformActor() actor: ResolvedPlatformActorContext,
    @Body() dto: ApprovePlatformRecoveryRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<AccountRecoveryStatusResponseDto> {
    return this.platformAuth.approveRecoveryCase(actor, dto, { correlationId });
  }

  @Public()
  @Post("recovery/redeem")
  @HttpCode(HttpStatus.OK)
  public async redeemRecovery(
    @Body() dto: RedeemAccountRecoveryRequestDto,
    @Req() req?: { readonly ip?: string; readonly socket?: { readonly remoteAddress?: string } },
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<AuthLoginResponseDto> {
    const clientIp = req?.ip ?? req?.socket?.remoteAddress;
    return this.platformAuth.redeemRecovery(dto, {
      correlationId,
      clientKey: clientIp,
    });
  }
}
