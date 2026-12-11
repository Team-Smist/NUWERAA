import { Logger } from "@nestjs/common";
import { redactSensitiveString } from "@nuweraa/shared";
import type {
  AdvisoryAiProvider,
  AdvisoryAiProviderRequest,
  AdvisoryAiProviderResult,
} from "./ai-provider.interface";

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}>;

export interface OpenAiAdvisoryProviderConfig {
  readonly apiKey?: string;
  readonly endpoint?: string;
  readonly model?: string;
  readonly fetchImpl?: FetchLike;
}

function sanitizeProviderError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSensitiveString(raw).replace(
    /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s"'<>]+/g,
    "[REDACTED_URI]",
  );
}

export class OpenAiAdvisoryProvider implements AdvisoryAiProvider {
  public readonly providerName = "openai-chat-completions";
  private readonly logger = new Logger(OpenAiAdvisoryProvider.name);

  constructor(private readonly config?: OpenAiAdvisoryProviderConfig) {}

  private resolveApiKey(): string {
    return (this.config?.apiKey ?? process.env.OPENAI_API_KEY ?? "").trim();
  }

  private resolveEndpoint(): string {
    const raw = (
      this.config?.endpoint ??
      process.env.OPENAI_API_ENDPOINT ??
      process.env.OPENAI_API_BASE_URL ??
      "https://api.openai.com/v1/chat/completions"
    ).trim();
    if (raw.endsWith("/chat/completions")) {
      return raw;
    }
    return `${raw.replace(/\/+$/, "")}/chat/completions`;
  }

  public isConfigured(): boolean {
    return this.resolveApiKey().length > 0;
  }

  public async complete(
    request: AdvisoryAiProviderRequest,
  ): Promise<AdvisoryAiProviderResult> {
    const apiKey = this.resolveApiKey();
    if (!apiKey) {
      return {
        ok: false,
        limitationReason:
          "External AI provider credentials (OPENAI_API_KEY) are not configured; returning deterministic advisory summary.",
      };
    }

    const fetchFn: FetchLike | undefined =
      this.config?.fetchImpl ?? (globalThis.fetch as FetchLike | undefined);
    if (typeof fetchFn !== "function") {
      return {
        ok: false,
        limitationReason:
          "HTTP fetch runtime is unavailable; returning deterministic advisory summary.",
      };
    }

    const endpoint = this.resolveEndpoint();
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => {
      controller.abort();
    }, request.timeoutMs);
    timeoutHandle.unref?.();

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: request.model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are NUWERAA's bounded advisory analytics assistant (D-049). " +
                "Respond ONLY with a valid JSON object containing keys: " +
                '{"summary": string, "highlights": string[], "confidenceNote": string, "limitations": string[]}. ' +
                "All guidance is strictly advisory and never alters KPI truth, permissions, alerts, or lifecycle states.",
            },
            {
              role: "user",
              content: JSON.stringify({
                capability: request.capability,
                tenantId: request.tenantId,
                organizationId: request.organizationId,
                scopedResourceIds: request.scopedResourceIds,
                context: request.scrubbedContext,
              }),
            },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `Advisory AI provider returned HTTP ${response.status} for correlationId=${redactSensitiveString(request.correlationId)}`,
        );
        return {
          ok: false,
          limitationReason: `External AI provider returned HTTP ${response.status}; returning deterministic advisory fallback.`,
        };
      }

      const rawBodyText = await response.text();
      return {
        ok: true,
        rawBodyText,
        model: request.model,
      };
    } catch (error: unknown) {
      const isAbort =
        (error instanceof Error && error.name === "AbortError") ||
        controller.signal.aborted;
      this.logger.warn(
        `Advisory AI provider call degraded (${isAbort ? "timeout" : "error"}): ${sanitizeProviderError(error)}`,
      );
      return {
        ok: false,
        limitationReason: isAbort
          ? `External AI provider timed out after ${request.timeoutMs}ms; returning deterministic advisory fallback.`
          : "External AI provider request failed; returning deterministic advisory fallback.",
      };
    } finally {
      clearTimeout(timeoutHandle);
    }
  }
}
