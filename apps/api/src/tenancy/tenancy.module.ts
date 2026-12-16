import { Module } from "@nestjs/common";
import { AuthModule } from "../auth";
import { PrismaModule } from "../prisma/prisma.module";
import {
  CustomerOrganizationController,
  PlatformTenancyController,
} from "./tenancy.controller";
import { TenancyService } from "./tenancy.service";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [PlatformTenancyController, CustomerOrganizationController],
  providers: [TenancyService],
  exports: [TenancyService],
})
export class TenancyModule {}
