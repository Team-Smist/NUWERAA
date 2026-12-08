import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from "@nestjs/common";
import {
  AI_CAPABILITY_TYPES,
  AiCapabilityType,
  AiInsightRequestDto,
  AiInsightResponseDto,
  redactSensitiveString,
  sanitizeAiContextPayload,
  validateAdvisoryAiResponse,
} from "@nuweraa/shared";

export const AI_ADVISORY_OPTIONS = "NUWERAA_AI_ADVISORY_OPTIONS" as const;

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
}>;

export interface AiAdvisoryOptions {
  readonly apiKey?: string;
  readonly endpoint?: string;
  readonly model?: string;
  readonly timeoutMs?: number;
  readonly defaultPromptVersion?: string;
  readonly fetchImpl?: FetchLike;
}

interface RawOpenAiChatCompletion {
  readonly model?: unknown;
  readonly choices?: ReadonlyArray<{
    readonly message?: {
      readonly content?: unknown;
    };
  }>;
}

const CAPABILITY_FALLBACK_LABELS: Readonly<Record<AiCapabilityType, string>> = {
  DASHBOARD_SUMMARY: "Dashboard KPI Summary",
  KPI_EXPLANATION: "KPI Observation Explanation",
  ROOT_CAUSE_HYPOTHESIS: "Root-Cause Hypothesis Review",
  ANOMALY_EXPLANATION: "Statistical Anomaly Cue Explanation",
  HIERARCHY_DRAFT: "Organization Structure Draft Review",
};

function sanitizeLogText(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return redactSensitiveString(raw).replace(
    /[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s"'<>]+/g,
    "[REDACTED_URI]",
  );
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/**
 * `D-049` & `D-11` Shared Bounded Advisory AI Adapter:
 * - Strictly enforces tenant & organization isolation (`tenantId`, `organizationId` mandatory).
 * - Scrubs secrets/credentials/tokens from context via `sanitizeAiContextPayload` before egress or fallback.
 * - Invokes configurable OpenAI chat completions endpoint ONLY when `OPENAI_API_KEY` is configured,
 *   guarded by `AbortController` timeout.
 * - Validates untrusted model JSON via `validateAdvisoryAiResponse` and degrades deterministically
 *   to `advisoryOnly: true, isFallback: true` whenever unconfigured, timed out, or malformed.
 */
@Injectable()
export class AiAdvisoryService {
  private readonly logger = new Logger(AiAdvisoryService.name);
  private readonly options?: AiAdvisoryOptions;

  constructor(
    @Optional()
    @Inject(AI_ADVISORY_OPTIONS)
    options?: AiAdvisoryOptions,
  ) {
    this.options = options;
  }

  async generateInsight(
    request: AiInsightRequestDto,
  ): Promise<AiInsightResponseDto> {
    this.assertValidRequest(request);

    const tenantId = request.tenantId.trim();
    const organizationId = request.organizationId.trim();
    const promptVersion =
      request.promptVersion?.trim() ||
      this.options?.defaultPromptVersion ||
      "v1.0-d049-advisory";
    const scrubbedContext = sanitizeAiContextPayload(
      request.sanitizedContext ?? {},
    );

    const apiKey = (
      this.options?.apiKey ??
      process.env.OPENAI_API_KEY ??
      ""
    ).trim();
    const configuredModel = (
      this.options?.model ??
      process.env.OPENAI_MODEL ??
      "gpt-4o-mini"
    ).trim();
    const endpoint = this.resolveEndpoint();
    const timeoutMs =
      this.options?.timeoutMs ??
      parsePositiveInt(process.env.OPENAI_TIMEOUT_MS, 8_000);

    if (!apiKey) {
      return this.buildDeterministicFallback({
        tenantId,
        organizationId,
        capability: request.capability,
        scopedResourceIds: request.scopedResourceIds,
        scrubbedContext,
        promptVersion,
        limitationReason:
          "External AI provider credentials (OPENAI_API_KEY) are not configured; returning deterministic advisory summary.",
      });
    }

    const fetchFn: FetchLike | undefined =
      this.options?.fetchImpl ?? (globalThis.fetch as FetchLike | undefined);

    if (typeof fetchFn !== "function") {
      return this.buildDeterministicFallback({
        tenantId,
        organizationId,
        capability: request.capability,
        scopedResourceIds: request.scopedResourceIds,
        scrubbedContext,
        promptVersion,
        limitationReason:
          "HTTP fetch runtime is unavailable; returning deterministic advisory summary.",
      });
    }

    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
    timeoutHandle.unref?.();

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: configuredModel,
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
                tenantId,
                organizationId,
                scopedResourceIds: request.scopedResourceIds,
                context: scrubbedContext,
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
        return this.buildDeterministicFallback({
          tenantId,
          organizationId,
          capability: request.capability,
          scopedResourceIds: request.scopedResourceIds,
          scrubbedContext,
          promptVersion,
          limitationReason: `External AI provider returned HTTP ${response.status}; returning deterministic advisory fallback.`,
        });
      }

      const rawBodyText = await response.text();
      return this.parseAndValidateProviderPayload({
        rawBodyText,
        tenantId,
        organizationId,
        capability: request.capability,
        scopedResourceIds: request.scopedResourceIds,
        scrubbedContext,
        configuredModel,
        promptVersion,
        correlationId: request.correlationId,
      });
    } catch (error: unknown) {
      const isAbort =
        (error instanceof Error && error.name === "AbortError") ||
        controller.signal.aborted;
      this.logger.warn(
        `Advisory AI provider call degraded (${isAbort ? "timeout" : "error"}): ${sanitizeLogText(error)}`,
      );
      return this.buildDeterministicFallback({
        tenantId,
        organizationId,
        capability: request.capability,
        scopedResourceIds: request.scopedResourceIds,
        scrubbedContext,
        promptVersion,
        limitationReason: isAbort
          ? `External AI provider timed out after ${timeoutMs}ms; returning deterministic advisory fallback.`
          : "External AI provider request failed; returning deterministic advisory fallback.",
      });
    } finally {
      clearTimeout(timeoutHandle);
    }
  }

  private assertValidRequest(request: AiInsightRequestDto): void {
    if (!request || typeof request !== "object") {
      throw new BadRequestException("AI insight request body is required.");
    }
    if (
      typeof request.tenantId !== "string" ||
      request.tenantId.trim().length === 0
    ) {
      throw new BadRequestException(
        "Authenticated non-empty tenantId is required for advisory AI requests (D-11).",
      );
    }
    if (
      typeof request.organizationId !== "string" ||
      request.organizationId.trim().length === 0
    ) {
      throw new BadRequestException(
        "Authenticated non-empty organizationId is required for advisory AI requests (D-11).",
      );
    }
    if (
      typeof request.actorUserId !== "string" ||
      request.actorUserId.trim().length === 0
    ) {
      throw new BadRequestException(
        "Authenticated non-empty actorUserId is required for advisory AI requests.",
      );
    }
    if (
      !(AI_CAPABILITY_TYPES as readonly string[]).includes(request.capability)
    ) {
      throw new BadRequestException(
        `Unsupported AI capability "${String(request.capability)}".`,
      );
    }
    if (!Array.isArray(request.scopedResourceIds)) {
      throw new BadRequestException(
        "scopedResourceIds must be an array of authorized resource identifiers.",
      );
    }
  }

  private resolveEndpoint(): string {
    const raw = (
      this.options?.endpoint ??
      process.env.OPENAI_API_ENDPOINT ??
      process.env.OPENAI_API_BASE_URL ??
      "https://api.openai.com/v1/chat/completions"
    ).trim();
    if (raw.endsWith("/chat/completions")) {
      return raw;
    }
    return `${raw.replace(/\/+$/, "")}/chat/completions`;
  }

  private parseAndValidateProviderPayload(params: {
    readonly rawBodyText: string;
    readonly tenantId: string;
    readonly organizationId: string;
    readonly capability: AiCapabilityType;
    readonly scopedResourceIds: readonly string[];
    readonly scrubbedContext: Readonly<Record<string, unknown>>;
    readonly configuredModel: string;
    readonly promptVersion: string;
    readonly correlationId: string;
  }): AiInsightResponseDto {
    let envelope: RawOpenAiChatCompletion | Record<string, unknown>;
    try {
      envelope = JSON.parse(params.rawBodyText) as
        | RawOpenAiChatCompletion
        | Record<string, unknown>;
    } catch {
      this.logger.warn(
        `Advisory AI provider returned non-JSON HTTP body for correlationId=${redactSensitiveString(params.correlationId)}`,
      );
      return this.buildDeterministicFallback({
        ...params,
        limitationReason:
          "External AI provider returned malformed JSON envelope; returning deterministic advisory fallback.",
      });
    }

    let parsedContent: Record<string, unknown>;
    const maybeChoiceContent = (envelope as RawOpenAiChatCompletion)?.choices?.[0]
      ?.message?.content;

    if (typeof maybeChoiceContent === "string") {
      try {
        const decoded = JSON.parse(maybeChoiceContent);
        if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) {
          throw new Error("Decoded model message content is not a JSON object.");
        }
        parsedContent = decoded as Record<string, unknown>;
      } catch {
        this.logger.warn(
          `Advisory AI model message content was not valid JSON for correlationId=${redactSensitiveString(params.correlationId)}`,
        );
        return this.buildDeterministicFallback({
          ...params,
          limitationReason:
            "Untrusted AI model content was not valid structured JSON; returning deterministic advisory fallback.",
        });
      }
    } else if (
      envelope &&
      typeof envelope === "object" &&
      !Array.isArray(envelope) &&
      "summary" in envelope
    ) {
      parsedContent = envelope as Record<string, unknown>;
    } else {
      return this.buildDeterministicFallback({
        ...params,
        limitationReason:
          "External AI provider response lacked structured completion content; returning deterministic advisory fallback.",
      });
    }

    const rawHighlights = parsedContent.highlights;
    const highlights =
      Array.isArray(rawHighlights) &&
      rawHighlights.every((item) => typeof item === "string")
        ? rawHighlights.map((item) => redactSensitiveString(item))
        : undefined;

    if (rawHighlights !== undefined && highlights === undefined) {
      return this.buildDeterministicFallback({
        ...params,
        limitationReason:
          "Untrusted AI model highlights failed schema validation; returning deterministic advisory fallback.",
      });
    }

    const rawLimitations = parsedContent.limitations;
    const modelLimitations =
      rawLimitations === undefined
        ? [
            "Advisory AI output only (D-049); verify against deterministic KPI observations and primary records.",
          ]
        : Array.isArray(rawLimitations) &&
            rawLimitations.every((item) => typeof item === "string")
          ? rawLimitations.map((item) => redactSensitiveString(item))
          : (rawLimitations as unknown as readonly string[]);

    const rawSummary =
      typeof parsedContent.summary === "string"
        ? redactSensitiveString(parsedContent.summary.trim())
        : (parsedContent.summary as unknown as string);

    const rawConfidenceNote =
      typeof parsedContent.confidenceNote === "string"
        ? redactSensitiveString(parsedContent.confidenceNote.trim())
        : undefined;

    // Preserve any untrusted overrides on advisoryOnly / tenantId / organizationId / capability
    // so validateAdvisoryAiResponse catches and rejects attempted scope or authority tampering!
    const candidate = {
      requestId: randomUUID(),
      tenantId:
        parsedContent.tenantId !== undefined
          ? (parsedContent.tenantId as string)
          : params.tenantId,
      organizationId:
        parsedContent.organizationId !== undefined
          ? (parsedContent.organizationId as string)
          : params.organizationId,
      capability:
        parsedContent.capability !== undefined
          ? (parsedContent.capability as AiCapabilityType)
          : params.capability,
      summary: rawSummary,
      ...(highlights ? { highlights } : {}),
      ...(rawConfidenceNote ? { confidenceNote: rawConfidenceNote } : {}),
      advisoryOnly: (parsedContent.advisoryOnly !== undefined
        ? parsedContent.advisoryOnly
        : true) as true,
      isFallback: false,
      limitations: modelLimitations,
      providerModel:
        typeof (envelope as RawOpenAiChatCompletion).model === "string"
          ? ((envelope as RawOpenAiChatCompletion).model as string)
          : params.configuredModel,
      promptVersion: params.promptVersion,
      generatedAt: new Date().toISOString(),
    } satisfies AiInsightResponseDto;

    const validation = validateAdvisoryAiResponse(
      candidate,
      params.tenantId,
      params.organizationId,
    );

    if (!validation.valid) {
      this.logger.warn(
        `Untrusted AI model output rejected by D-049 validator (${validation.errors.join("; ")})`,
      );
      return this.buildDeterministicFallback({
        ...params,
        limitationReason:
          "Untrusted AI model output failed D-049 advisory contract validation; returning deterministic advisory fallback.",
      });
    }

    return candidate;
  }

  private buildDeterministicFallback(params: {
    readonly tenantId: string;
    readonly organizationId: string;
    readonly capability: AiCapabilityType;
    readonly scopedResourceIds: readonly string[];
    readonly scrubbedContext: Readonly<Record<string, unknown>>;
    readonly promptVersion: string;
    readonly limitationReason: string;
  }): AiInsightResponseDto {
    const label = CAPABILITY_FALLBACK_LABELS[params.capability];
    const contextKeys = Object.keys(params.scrubbedContext).sort();
    const resourceCount = params.scopedResourceIds.length;

    const fallback: AiInsightResponseDto = {
      requestId: randomUUID(),
      tenantId: params.tenantId,
      organizationId: params.organizationId,
      capability: params.capability,
      summary: `${label} (deterministic advisory fallback): evaluated ${resourceCount} scoped resource(s) across ${contextKeys.length} sanitized context field(s). Refer directly to deterministic KPI statuses, targets, and audit records for authoritative decisions.`,
      highlights: [
        `Scoped resources inspected: ${resourceCount}`,
        `Sanitized context fields available: ${contextKeys.length > 0 ? contextKeys.join(", ") : "none"}`,
      ],
      confidenceNote:
        "Deterministic rule-based fallback; external generative model output was not used.",
      advisoryOnly: true,
      isFallback: true,
      limitations: [
        params.limitationReason,
        "Advisory cue only (D-049): never alters KPI truth, permissions, alerts, or lifecycle states.",
      ],
      providerModel: "deterministic-fallback-v1",
      promptVersion: params.promptVersion,
      generatedAt: new Date().toISOString(),
    };

    const validation = validateAdvisoryAiResponse(
      fallback,
      params.tenantId,
      params.organizationId,
    );
    if (!validation.valid) {
      throw new Error(
        `Internal invariant failure: deterministic fallback failed D-049 validation: ${validation.errors.join(", ")}`,
      );
    }

    return fallback;
  }
}
