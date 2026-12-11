import { Module } from "@nestjs/common";
import { AiModule } from "./ai/ai.module";
import { AuthModule } from "./auth/auth.module";
import { HealthModule } from "./health/health.module";
import { KpiModule } from "./kpi/kpi.module";
import { PrismaModule } from "./prisma/prisma.module";
import { WorkerModule } from "./worker/worker.module";

@Module({
  imports: [
    PrismaModule,
    WorkerModule,
    HealthModule,
    AuthModule,
    AiModule,
    KpiModule,
  ],
})
export class AppModule {}
