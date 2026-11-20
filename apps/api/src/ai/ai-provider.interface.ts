
import type {
  AIInsightRequest,
  AIProviderResult,
} from "./ai.types";

export interface AIProvider {
  readonly providerName: string;

  generateInsight(
    request: AIInsightRequest,
    timeoutMs: number,
  ): Promise<AIProviderResult>;
}
