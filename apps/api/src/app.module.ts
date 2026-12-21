import { Module } from "@nestjs/common";
import { AiModule } from "./ai/ai.module";
import { AuthModule } from "./auth/auth.module";
import { DataSourcesModule } from "./data-sources/data-sources.module";
import { HealthModule } from "./health/health.module";
import { KpiModule } from "./kpi/kpi.module";
import { PlatformOperationsModule } from "./operations/platform-operations.module";
import { PrismaModule } from "./prisma/prisma.module";
import { TenancyModule } from "./tenancy/tenancy.module";
import { WorkerModule } from "./worker/worker.module";

@Module({
  imports: [
    PrismaModule,
    WorkerModule,
    HealthModule,
    AuthModule,
    AiModule,
    KpiModule,
    PlatformOperationsModule,
    DataSourcesModule,
    TenancyModule,
  ],
})
export class AppModule {}
