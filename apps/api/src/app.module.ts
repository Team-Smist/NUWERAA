import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
import { PrismaModule } from "./prisma/prisma.module";
import { KpiModule } from "./kpi/kpi.module";

@Module({
  imports: [PrismaModule, KpiModule],
  controllers: [HealthController],
})
export class AppModule {}
