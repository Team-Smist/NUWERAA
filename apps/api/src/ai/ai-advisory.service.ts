import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from "@nestjs/common";
import {
  AdvisoryAiStatusDto,
  AI_CAPABILITY_TYPES,
  AiCapabilityType,
  AiInsightRequestDto,
  AiInsightResponseDto,
  OperationalIncidentAdvisoryResponseDto,
  OperationalIncidentService,
  OperationalIncidentSeverity,
  OperationalIncidentStatus,
  redactSensitiveString,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
  sanitizeAiContextPayload,
  validateAdvisoryAiResponse,
} from "@nuweraa/shared";
import {
  AI_ADVISORY_PROVIDER,
  AdvisoryAiProvider,
} from "./ai-provider.interface";
import {
  FetchLike,
  OpenAiAdvisoryProvider,
} from "./openai-advisory.provider";

export const AI_ADVISORY_OPTIONS = "NUWERAA_AI_ADVISORY_OPTIONS" as const;

export type { FetchLike };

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

const SERVICE_INCIDENT_CHECKS: Readonly<
  Record<OperationalIncidentService, readonly string[]>
> = {
  api: [
    "Inspect /api/v1/health/live and API structured latency logs.",
    "Verify upstream proxy connectivity and NestJS exception logs.",
  ],
  database: [
    "Verify PostgreSQL connectivity via /api/v1/health/ready and check connection pool saturation.",
    "Confirm active migration baseline and lock contention without executing destructive DDL.",
  ],
  worker: [
    "Check Worker Queue backlog depth and failedTaskCount in runtime telemetry.",
    "Use allowlisted TRIGGER_WORKER_TICK or RESTART_WORKER only after confirming root cause.",
  ],
  scheduler: [
    "Inspect Scheduler Tick age against heartbeatStaleThresholdMs and per-job lastError fields.",
    "Confirm M03/M04 D-09 coordinator jobs are not stuck inFlight before triggering a tick.",
  ],
  "ai-adapter": [
    "Check OPENAI_TIMEOUT_MS responsiveness and confirm deterministic fallback remains active.",
    "Confirm zero sensitive context payloads were logged or sent upstream.",
  ],
};

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/**
 * `D-049` & `D-11` Shared Bounded Advisory AI Adapter:
 * - Uses injectable `AdvisoryAiProvider` abstraction (`OpenAiAdvisoryProvider` default).
 * - Enforces explicit authorization (`generateAuthorizedInsight`) + tenant & organization isolation.
 * - Scrubs secrets/credentials/tokens from context via `sanitizeAiContextPayload` before egress or fallback.
 * - Enforces configurable timeout + strict `validateAdvisoryAiResponse` and deterministic fallback.
 */
@Injectable()
export class AiAdvisoryService {
  private readonly logger = new Logger(AiAdvisoryService.name);
  private readonly options?: AiAdvisoryOptions;
  private readonly injectedProvider?: AdvisoryAiProvider;

  constructor(
    @Optional()
    @Inject(AI_ADVISORY_OPTIONS)
    options?: AiAdvisoryOptions,
    @Optional()
    @Inject(AI_ADVISORY_PROVIDER)
    provider?: AdvisoryAiProvider,
  ) {
    this.options = options;
    this.injectedProvider = provider;
  }

  private resolveProvider(): AdvisoryAiProvider {
    if (this.injectedProvider) {
      return this.injectedProvider;
    }
    return new OpenAiAdvisoryProvider({
      apiKey: this.options?.apiKey,
      endpoint: this.options?.endpoint,
      model: this.options?.model,
      fetchImpl: this.options?.fetchImpl,
    });
  }

  private resolveModel(): string {
    return (
      this.options?.model ??
      process.env.OPENAI_MODEL ??
      "gpt-4o-mini"
    ).trim();
  }

  private resolveTimeoutMs(): number {
    return (
      this.options?.timeoutMs ??
      parsePositiveInt(process.env.OPENAI_TIMEOUT_MS, 8_000)
    );
  }

  /**
   * Returns safe, non-secret status metadata for Control Console AI-advisory visibility (`DEMO_14`).
   */
  public getAdvisoryStatus(): AdvisoryAiStatusDto {
    const provider = this.resolveProvider();
    return {
      configured: provider.isConfigured(),
      providerName: provider.providerName,
      model: this.resolveModel(),
      timeoutMs: this.resolveTimeoutMs(),
      advisoryOnly: true,
      fallbackMode: "DETERMINISTIC_FALLBACK",
      capabilities: AI_CAPABILITY_TYPES,
    };
  }

  /**
   * Enforces explicit server-derived customer authorization before AI invocation (`D-033`, `D-042`, `D-049`, `D-11`).
   */
  public assertAuthorizedForAiInvocation(
    actor: ResolvedCustomerActorContext,
    request: Pick<AiInsightRequestDto, "tenantId" | "organizationId" | "actorUserId">,
  ): void {
    if (!actor || actor.domain !== "CUSTOMER") {
      throw new ForbiddenException(
        "Only authenticated customer actors may invoke advisory AI insights.",
      );
    }
    if (actor.tenantLifecycleState === "DEACTIVATED") {
      throw new ForbiddenException(
        "Advisory AI is permanently disabled for deactivated tenants (D-042).",
      );
    }
    if (actor.tenantLifecycleState === "SUSPENDED") {
      throw new ForbiddenException(
        "Advisory AI invocations are blocked while tenant is suspended (D-033).",
      );
    }
    if (!actor.permissionCodes.includes("VIEW")) {
      throw new ForbiddenException(
        "Missing VIEW permission required for advisory AI invocation.",
      );
    }
    if (request.tenantId && request.tenantId !== actor.tenantId) {
      throw new ForbiddenException(
        "Cross-tenant advisory AI request rejected.",
      );
    }
    if (
      request.organizationId &&
      request.organizationId !== actor.organizationId
    ) {
      throw new ForbiddenException(
        "Cross-organization advisory AI request rejected.",
      );
    }
    if (request.actorUserId && request.actorUserId !== actor.actorId) {
      throw new ForbiddenException(
        "Actor identity mismatch in advisory AI request.",
      );
    }
  }

  public async generateAuthorizedInsight(
    actor: ResolvedCustomerActorContext,
    request: Omit<AiInsightRequestDto, "tenantId" | "organizationId" | "actorUserId"> &
      Partial<Pick<AiInsightRequestDto, "tenantId" | "organizationId" | "actorUserId">>,
  ): Promise<AiInsightResponseDto> {
    this.assertAuthorizedForAiInvocation(actor, {
      tenantId: request.tenantId ?? actor.tenantId,
      organizationId: request.organizationId ?? actor.organizationId,
      actorUserId: request.actorUserId ?? actor.actorId,
    });

    return this.generateInsight({
      ...request,
      tenantId: actor.tenantId,
      organizationId: actor.organizationId,
      actorUserId: actor.actorId,
    });
  }

  /**
   * Generates a strictly advisory (`D-049`) incident triage summary for authorized platform operators.
   * Uses minimal sanitized incident fields and falls back deterministically when OpenAI is unconfigured or errors.
   */
  public async generatePlatformIncidentAdvisory(
    actor: ResolvedPlatformActorContext,
    input: {
      readonly incidentId: string;
      readonly serviceName: OperationalIncidentService;
      readonly severity: OperationalIncidentSeverity;
      readonly status: OperationalIncidentStatus;
      readonly title: string;
      readonly recentNotes: readonly string[];
      readonly correlationId: string;
    },
  ): Promise<OperationalIncidentAdvisoryResponseDto> {
    if (!actor || actor.domain !== "PLATFORM") {
      throw new ForbiddenException(
        "Only authenticated platform operators may request platform incident advisories.",
      );
    }
    if (!actor.permissionCodes.includes("VIEW")) {
      throw new ForbiddenException(
        "Missing VIEW permission required for platform incident advisory.",
      );
    }

    const scrubbedTitle = redactSensitiveString(input.title).slice(0, 200);
    const scrubbedNotes = input.recentNotes
      .slice(-5)
      .map((note) => redactSensitiveString(note).slice(0, 240));
    const scrubbedContext = sanitizeAiContextPayload({
      serviceName: input.serviceName,
      severity: input.severity,
      status: input.status,
      title: scrubbedTitle,
      recentNotes: scrubbedNotes,
    });

    const provider = this.resolveProvider();
    const configuredModel = this.resolveModel();
    const timeoutMs = this.resolveTimeoutMs();
    const defaultChecks =
      SERVICE_INCIDENT_CHECKS[input.serviceName] ?? SERVICE_INCIDENT_CHECKS.api;

    if (!provider.isConfigured()) {
      return this.buildIncidentFallback({
        incidentId: input.incidentId,
        serviceName: input.serviceName,
        severity: input.severity,
        status: input.status,
        title: scrubbedTitle,
        noteCount: scrubbedNotes.length,
        defaultChecks,
        limitationReason:
          "External AI provider credentials (OPENAI_API_KEY) are not configured; returning deterministic advisory triage.",
      });
    }

    const result = await provider.complete({
      tenantId: "PLATFORM",
      organizationId: "PLATFORM_OPERATIONS",
      capability: "ROOT_CAUSE_HYPOTHESIS",
      scopedResourceIds: [input.incidentId],
      scrubbedContext,
      model: configuredModel,
      timeoutMs,
      correlationId: input.correlationId,
    });

    if (!result.ok) {
      return this.buildIncidentFallback({
        incidentId: input.incidentId,
        serviceName: input.serviceName,
        severity: input.severity,
        status: input.status,
        title: scrubbedTitle,
        noteCount: scrubbedNotes.length,
        defaultChecks,
        limitationReason: result.limitationReason,
      });
    }

    try {
      const envelope = JSON.parse(result.rawBodyText) as RawOpenAiChatCompletion;
      const contentText = envelope?.choices?.[0]?.message?.content;
      const parsed =
        typeof contentText === "string"
          ? (JSON.parse(contentText) as Record<string, unknown>)
          : (envelope as unknown as Record<string, unknown>);
      const rawSummary =
        typeof parsed?.summary === "string"
          ? redactSensitiveString(parsed.summary.trim())
          : "";
      if (!rawSummary) {
        throw new Error("Missing advisory summary field.");
      }
      const rawHighlights = parsed?.highlights;
      const nextChecks =
        Array.isArray(rawHighlights) &&
        rawHighlights.length > 0 &&
        rawHighlights.every((item) => typeof item === "string")
          ? rawHighlights.map((item) => redactSensitiveString(item))
          : defaultChecks;

      return {
        incidentId: input.incidentId,
        advisoryOnly: true,
        isFallback: false,
        summary: rawSummary,
        recommendedNextChecks: nextChecks,
        limitations: [
          "Advisory AI triage only (D-049): operator confirmation and allowlisted actions are required for all state changes.",
        ],
        providerModel: result.model ?? configuredModel,
        generatedAt: new Date().toISOString(),
      };
    } catch {
      return this.buildIncidentFallback({
        incidentId: input.incidentId,
        serviceName: input.serviceName,
        severity: input.severity,
        status: input.status,
        title: scrubbedTitle,
        noteCount: scrubbedNotes.length,
        defaultChecks,
        limitationReason:
          "External AI provider returned invalid structured payload; returning deterministic advisory triage.",
      });
    }
  }

  private buildIncidentFallback(params: {
    readonly incidentId: string;
    readonly serviceName: OperationalIncidentService;
    readonly severity: OperationalIncidentSeverity;
    readonly status: OperationalIncidentStatus;
    readonly title: string;
    readonly noteCount: number;
    readonly defaultChecks: readonly string[];
    readonly limitationReason: string;
  }): OperationalIncidentAdvisoryResponseDto {
    return {
      incidentId: params.incidentId,
      advisoryOnly: true,
      isFallback: true,
      summary: `Advisory triage (${params.severity} ${params.serviceName}, status ${params.status}): "${params.title}" with ${params.noteCount} recent update note(s). Verify live /api/v1/health/ready telemetry before executing an allowlisted remediation.`,
      recommendedNextChecks: [...params.defaultChecks],
      limitations: [
        params.limitationReason,
        "Advisory AI output only (D-049): never alters incident state, permissions, or tenant lifecycle.",
      ],
      providerModel: "deterministic-fallback-v1",
      generatedAt: new Date().toISOString(),
    };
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

    const configuredModel = this.resolveModel();
    const timeoutMs = this.resolveTimeoutMs();
    const provider = this.resolveProvider();

    if (!provider.isConfigured()) {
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

    const providerResult = await provider.complete({
      tenantId,
      organizationId,
      capability: request.capability,
      scopedResourceIds: request.scopedResourceIds,
      scrubbedContext,
      model: configuredModel,
      timeoutMs,
      correlationId: request.correlationId,
    });

    if (!providerResult.ok) {
      return this.buildDeterministicFallback({
        tenantId,
        organizationId,
        capability: request.capability,
        scopedResourceIds: request.scopedResourceIds,
        scrubbedContext,
        promptVersion,
        limitationReason: providerResult.limitationReason,
      });
    }

    return this.parseAndValidateProviderPayload({
      rawBodyText: providerResult.rawBodyText,
      tenantId,
      organizationId,
      capability: request.capability,
      scopedResourceIds: request.scopedResourceIds,
      scrubbedContext,
      configuredModel: providerResult.model ?? configuredModel,
      promptVersion,
      correlationId: request.correlationId,
    });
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
