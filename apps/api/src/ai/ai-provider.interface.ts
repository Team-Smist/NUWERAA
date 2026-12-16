import type { AiCapabilityType } from "@nuweraa/shared";

export const AI_ADVISORY_PROVIDER = "NUWERAA_AI_ADVISORY_PROVIDER" as const;

export interface AdvisoryAiProviderRequest {
  readonly tenantId: string;
  readonly organizationId: string;
  readonly capability: AiCapabilityType;
  readonly scopedResourceIds: readonly string[];
  readonly scrubbedContext: Readonly<Record<string, unknown>>;
  readonly model: string;
  readonly timeoutMs: number;
  readonly correlationId: string;
}

export type AdvisoryAiProviderResult =
  | {
      readonly ok: true;
      readonly rawBodyText: string;
      readonly model?: string;
    }
  | {
      readonly ok: false;
      readonly limitationReason: string;
    };

export interface AdvisoryAiProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  complete(request: AdvisoryAiProviderRequest): Promise<AdvisoryAiProviderResult>;
}
