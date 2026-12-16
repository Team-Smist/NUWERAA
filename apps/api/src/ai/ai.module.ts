import { Module } from "@nestjs/common";
import { AiAdvisoryService } from "./ai-advisory.service";
import { AI_ADVISORY_PROVIDER } from "./ai-provider.interface";
import { AnomalyDetectionService } from "./anomaly-detection.service";
import { OpenAiAdvisoryProvider } from "./openai-advisory.provider";

@Module({
  providers: [
    AnomalyDetectionService,
    {
      provide: AI_ADVISORY_PROVIDER,
      useFactory: () => new OpenAiAdvisoryProvider(),
    },
    AiAdvisoryService,
  ],
  exports: [AnomalyDetectionService, AI_ADVISORY_PROVIDER, AiAdvisoryService],
})
export class AiModule {}
