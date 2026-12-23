import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import type {
  AccountRecoveryStatusResponseDto,
  AuthLoginResponseDto,
  BootstrapResponseDto,
  CreateCustomerInvitationRequestDto,
  CustomerBootstrapRequestDto,
  CustomerInvitationSummaryDto,
  CustomerLoginRequestDto,
  CustomerMembershipViewDto,
  CustomerSessionResponseDto,
  CustomerUserSummaryDto,
  InitiateAccountRecoveryRequestDto,
  InvitationCreatedResponseDto,
  LogoutResponseDto,
  MfaChallengeRequestDto,
  MfaChallengeResponseDto,
  MfaEnrollRequestDto,
  MfaEnrollResponseDto,
  MfaVerifyEnrollmentRequestDto,
  MfaVerifyEnrollmentResponseDto,
  RedeemAccountRecoveryRequestDto,
  RedeemInvitationRequestDto,
  RedeemInvitationResponseDto,
  ResolvedCustomerActorContext,
} from "@nuweraa/shared";
import {
  buildClearSessionCookieHeader,
  buildSessionSetCookieHeader,
} from "./crypto.util";
import { CustomerAuthService } from "./customer-auth.service";
import {
  AllowInactiveTenantLogout,
  AuthenticatedHttpRequest,
  CurrentCustomerActor,
  CustomerAuthenticated,
  Public,
  RequireCustomerPermission,
} from "./decorators";

export interface HttpResponseCookieCarrier {
  setHeader?: (name: string, value: string) => unknown;
  header?: (name: string, value: string) => unknown;
}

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

@Controller("auth/customer")
export class CustomerAuthController {
  constructor(private readonly customerAuth: CustomerAuthService) {}

  @Public()
  @Post("bootstrap")
  @HttpCode(HttpStatus.CREATED)
  public async bootstrap(
    @Body() dto: CustomerBootstrapRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<BootstrapResponseDto> {
    return this.customerAuth.bootstrap(dto, { correlationId });
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  public async login(
    @Body() dto: CustomerLoginRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<AuthLoginResponseDto> {
    return this.customerAuth.login(dto, {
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
    return this.customerAuth.enrollMfa(dto, { correlationId });
  }

  @Public()
  @Post("mfa/verify")
  @HttpCode(HttpStatus.OK)
  public async verifyMfa(
    @Body() dto: MfaVerifyEnrollmentRequestDto,
    @Res({ passthrough: true }) res?: HttpResponseCookieCarrier,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<MfaVerifyEnrollmentResponseDto> {
    const result = await this.customerAuth.verifyMfaEnrollment(dto, {
      correlationId,
    });
    writeSetCookieHeader(
      res,
      buildSessionSetCookieHeader({
        domain: "CUSTOMER",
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
    const result = await this.customerAuth.completeMfaChallenge(dto, {
      correlationId,
    });
    writeSetCookieHeader(
      res,
      buildSessionSetCookieHeader({
        domain: "CUSTOMER",
        rawToken: result.rawSessionToken,
        expiresAt: result.sessionExpiresAt,
      }),
    );
    return result.dto;
  }

  @CustomerAuthenticated()
  @Get("session")
  @HttpCode(HttpStatus.OK)
  public getSession(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Req() req: AuthenticatedHttpRequest,
  ): CustomerSessionResponseDto {
    return this.customerAuth.getSession(
      actor,
      req.nuweraaCustomerSessionExpiresAt ?? new Date().toISOString(),
    );
  }

  @CustomerAuthenticated()
  @AllowInactiveTenantLogout()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  public async logout(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Res({ passthrough: true }) res?: HttpResponseCookieCarrier,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<LogoutResponseDto> {
    const result = await this.customerAuth.logout(actor, { correlationId });
    writeSetCookieHeader(res, buildClearSessionCookieHeader("CUSTOMER"));
    return result;
  }

  @RequireCustomerPermission("ADMINISTER")
  @Post("invitations")
  @HttpCode(HttpStatus.CREATED)
  public async createInvitation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Body() dto: CreateCustomerInvitationRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<InvitationCreatedResponseDto> {
    return this.customerAuth.createInvitation(actor, dto, { correlationId });
  }

  @RequireCustomerPermission("VIEW")
  @Get("invitations")
  @HttpCode(HttpStatus.OK)
  public async listInvitations(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Headers("x-correlation-id") correlationId?: string,
  ): Promise<CustomerInvitationSummaryDto[]> {
    return this.customerAuth.listInvitations(actor, { correlationId });
  }

  @RequireCustomerPermission("ADMINISTER")
  @Post("invitations/:invitationId/revoke")
  @HttpCode(HttpStatus.OK)
  public async revokeInvitation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("invitationId") invitationId: string,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<CustomerInvitationSummaryDto> {
    return this.customerAuth.revokeInvitation(actor, invitationId, {
      correlationId,
      clientKey: forwardedFor,
    });
  }

  @RequireCustomerPermission("ADMINISTER")
  @Post("invitations/:invitationId/resend")
  @HttpCode(HttpStatus.OK)
  public async resendInvitation(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
    @Param("invitationId") invitationId: string,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<InvitationCreatedResponseDto> {
    return this.customerAuth.resendInvitation(actor, invitationId, {
      correlationId,
      clientKey: forwardedFor,
    });
  }

  @RequireCustomerPermission("VIEW")
  @Get("users")
  @HttpCode(HttpStatus.OK)
  public async listUsers(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ): Promise<CustomerUserSummaryDto[]> {
    return this.customerAuth.listUsers(actor);
  }

  @RequireCustomerPermission("VIEW")
  @Get("memberships")
  @HttpCode(HttpStatus.OK)
  public async listMemberships(
    @CurrentCustomerActor() actor: ResolvedCustomerActorContext,
  ): Promise<CustomerMembershipViewDto[]> {
    return this.customerAuth.listMemberships(actor);
  }

  @Public()
  @Post("invitations/redeem")
  @HttpCode(HttpStatus.OK)
  public async redeemInvitation(
    @Body() dto: RedeemInvitationRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<RedeemInvitationResponseDto> {
    return this.customerAuth.redeemInvitation(dto, {
      correlationId,
      clientKey: forwardedFor,
    });
  }

  @Public()
  @Post("recovery/initiate")
  @HttpCode(HttpStatus.OK)
  public async initiateRecovery(
    @Body() dto: InitiateAccountRecoveryRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<AccountRecoveryStatusResponseDto> {
    return this.customerAuth.initiateRecovery(dto, {
      correlationId,
      clientKey: forwardedFor,
    });
  }

  @Public()
  @Post("recovery/redeem")
  @HttpCode(HttpStatus.OK)
  public async redeemRecovery(
    @Body() dto: RedeemAccountRecoveryRequestDto,
    @Headers("x-correlation-id") correlationId?: string,
    @Headers("x-forwarded-for") forwardedFor?: string,
  ): Promise<AuthLoginResponseDto> {
    return this.customerAuth.redeemRecovery(dto, {
      correlationId,
      clientKey: forwardedFor,
    });
  }
}
