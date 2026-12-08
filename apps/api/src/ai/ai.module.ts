import { Module } from "@nestjs/common";
import { AiAdvisoryService } from "./ai-advisory.service";
import { AnomalyDetectionService } from "./anomaly-detection.service";

@Module({
  providers: [AnomalyDetectionService, AiAdvisoryService],
  exports: [AnomalyDetectionService, AiAdvisoryService],
})
export class AiModule {}
