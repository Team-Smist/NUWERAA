import { Module } from "@nestjs/common";
import { AiModule } from "../ai/ai.module";
import { HealthModule } from "../health/health.module";
import { WorkerModule } from "../worker/worker.module";
import { PlatformOperationsController } from "./platform-operations.controller";
import { PlatformOperationsService } from "./platform-operations.service";

@Module({
  imports: [HealthModule, WorkerModule, AiModule],
  controllers: [PlatformOperationsController],
  providers: [PlatformOperationsService],
  exports: [PlatformOperationsService],
})
export class PlatformOperationsModule {}
