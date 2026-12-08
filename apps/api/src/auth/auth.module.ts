import { Global, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { PrismaModule } from "../prisma/prisma.module";
import { ActorContextService } from "./actor-context.service";
import { AuthAuditService } from "./auth-audit.service";
import { AuthOutboxService } from "./auth-outbox.service";
import { CustomerAuthController } from "./customer-auth.controller";
import { CustomerAuthService } from "./customer-auth.service";
import { NuweraaGlobalAuthGuard } from "./nuweraa-auth.guard";
import { PlatformAuthController } from "./platform-auth.controller";
import { PlatformAuthService } from "./platform-auth.service";

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [CustomerAuthController, PlatformAuthController],
  providers: [
    AuthAuditService,
    AuthOutboxService,
    ActorContextService,
    CustomerAuthService,
    PlatformAuthService,
    NuweraaGlobalAuthGuard,
    {
      provide: APP_GUARD,
      useClass: NuweraaGlobalAuthGuard,
    },
  ],
  exports: [
    AuthAuditService,
    AuthOutboxService,
    ActorContextService,
    CustomerAuthService,
    PlatformAuthService,
    NuweraaGlobalAuthGuard,
  ],
})
export class AuthModule {}
