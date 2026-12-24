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
  readonly headers?: Pick<Headers, "get">;
  readonly body?: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}>;

export interface OpenAiAdvisoryProviderConfig {
  readonly apiKey?: string;
  readonly endpoint?: string;
  readonly model?: string;
  readonly fetchImpl?: FetchLike;
}

export const MAX_PROVIDER_RESPONSE_BYTES = 64 * 1024;

function sanitizeProviderError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSensitiveString(raw).replace(
    /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s"'<>]+/g,
    "[REDACTED_URI]",
  );
}

async function readBoundedResponseText(response: {
  readonly headers?: Pick<Headers, "get">;
  readonly body?: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}): Promise<string> {
  const declaredLength = Number(response.headers?.get("content-length"));
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_PROVIDER_RESPONSE_BYTES
  ) {
    throw new Error("Provider response exceeded the configured size limit");
  }

  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > MAX_PROVIDER_RESPONSE_BYTES) {
      throw new Error("Provider response exceeded the configured size limit");
    }
    return text;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_PROVIDER_RESPONSE_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new Error("Provider response exceeded the configured size limit");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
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
    const candidate = raw.endsWith("/chat/completions")
      ? raw
      : `${raw.replace(/\/+$/, "")}/chat/completions`;
    const parsed = new URL(candidate);
    if (
      parsed.protocol !== "https:" ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password ||
      parsed.hash
    ) {
      throw new Error("AI provider endpoint must be a credential-free HTTPS URL");
    }
    return parsed.toString();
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

    let endpoint: string;
    try {
      endpoint = this.resolveEndpoint();
    } catch {
      return {
        ok: false,
        limitationReason:
          "External AI provider endpoint is invalid or not HTTPS; returning deterministic advisory fallback.",
      };
    }

    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => {
      controller.abort();
    }, request.timeoutMs);
    timeoutHandle.unref?.();

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        redirect: "error",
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

      const rawBodyText = await readBoundedResponseText(response);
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
          : "External AI provider request failed or returned an oversized response; returning deterministic advisory fallback.",
      };
    } finally {
      clearTimeout(timeoutHandle);
    }
  }
}
