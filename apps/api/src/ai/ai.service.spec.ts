import "reflect-metadata";
import { BadRequestException, ForbiddenException, Logger } from "@nestjs/common";
import {
  AiInsightRequestDto,
  ResolvedCustomerActorContext,
} from "@nuweraa/shared";
import { AiAdvisoryService, FetchLike } from "./ai-advisory.service";
import type { AdvisoryAiProvider } from "./ai-provider.interface";
import {
  AnomalyDetectionService,
  MODIFIED_Z_SCORE_CONSTANT,
} from "./anomaly-detection.service";

describe("AnomalyDetectionService & AiAdvisoryService (D-048, D-049, D-11)", () => {
  const originalOpenAiKey = process.env.OPENAI_API_KEY;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    if (originalOpenAiKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = originalOpenAiKey;
    }
    jest.restoreAllMocks();
  });

  describe("AnomalyDetectionService (D-048 Rolling Median + MAD)", () => {
    const anomalyService = new AnomalyDetectionService();

    it("returns INSUFFICIENT_HISTORY when fewer than 20 prior observations exist", () => {
      const nineteenPriors = Array.from({ length: 19 }, (_, idx) => 100 + idx);
      const result = anomalyService.evaluateObservation({
        priorObservations: nineteenPriors,
        currentObservation: 999,
      });

      expect(result).toEqual({
        verdict: "INSUFFICIENT_HISTORY",
        isAnomalyCue: false,
        advisoryOnly: true,
        method: "ROLLING_MEDIAN_MAD",
        currentObservation: 999,
        priorObservationCount: 19,
        minimumPriorObservations: 20,
        threshold: 3.5,
        rollingMedian: null,
        mad: null,
        modifiedZScore: null,
      });
    });

    it("returns ZERO_VARIANCE when MAD is zero across >= 20 prior observations", () => {
      const constantPriors = Array.from({ length: 22 }, () => 50);
      const result = anomalyService.evaluateObservation({
        priorObservations: constantPriors,
        currentObservation: 250,
      });

      expect(result.verdict).toBe("ZERO_VARIANCE");
      expect(result.isAnomalyCue).toBe(false);
      expect(result.advisoryOnly).toBe(true);
      expect(result.rollingMedian).toBe(50);
      expect(result.mad).toBe(0);
      expect(result.modifiedZScore).toBeNull();
    });

    it("computes deterministic rolling median, MAD, and NORMAL verdict when modified Z-score < 3.5", () => {
      // 20 prior points: 10 values at 90 and 10 values at 110 -> median = 100, all |x - 100| = 10 -> MAD = 10
      const priors = [
        ...Array.from({ length: 10 }, () => 90),
        ...Array.from({ length: 10 }, () => 110),
      ];
      // Current observation = 130 -> |130 - 100| = 30 -> modified Z = 0.6745 * 30 / 10 = 2.0235 (< 3.5)
      const result = anomalyService.evaluateObservation({
        priorObservations: priors,
        currentObservation: 130,
      });

      expect(result.verdict).toBe("NORMAL");
      expect(result.isAnomalyCue).toBe(false);
      expect(result.advisoryOnly).toBe(true);
      expect(result.rollingMedian).toBe(100);
      expect(result.mad).toBe(10);
      expect(result.modifiedZScore).toBeCloseTo(2.0235, 6);
    });

    it("returns ANOMALY_CUE when modified Z-score >= 3.5 (including exact 3.5 threshold)", () => {
      // Same reference window: median = 100, MAD = 10
      const priors = [
        ...Array.from({ length: 10 }, () => 90),
        ...Array.from({ length: 10 }, () => 110),
      ];
      // Exact threshold delta: 3.5 * 10 / 0.6745
      const exactThresholdValue = 100 + (3.5 * 10) / MODIFIED_Z_SCORE_CONSTANT;
      const exactResult = anomalyService.evaluateObservation({
        priorObservations: priors,
        currentObservation: exactThresholdValue,
      });

      expect(exactResult.verdict).toBe("ANOMALY_CUE");
      expect(exactResult.isAnomalyCue).toBe(true);
      expect(exactResult.advisoryOnly).toBe(true);
      expect(exactResult.modifiedZScore).toBeCloseTo(3.5, 6);

      // Clear outlier: currentObservation = 180 -> modified Z = 0.6745 * 80 / 10 = 5.396 (>= 3.5)
      const outlierResult = anomalyService.evaluateObservation({
        priorObservations: priors,
        currentObservation: 180,
      });
      expect(outlierResult.verdict).toBe("ANOMALY_CUE");
      expect(outlierResult.isAnomalyCue).toBe(true);
      expect(outlierResult.modifiedZScore).toBeCloseTo(5.396, 6);
    });

    it("excludes the current observation from its own rolling reference window in evaluateTimeSeries", () => {
      // 20 total points = 19 prior + 1 current -> must be INSUFFICIENT_HISTORY when current is excluded!
      const twentyTotalPoints = [
        ...Array.from({ length: 19 }, (_, i) => 10 + i),
        5_000,
      ];
      const insufficient =
        anomalyService.evaluateTimeSeries(twentyTotalPoints);
      expect(insufficient.verdict).toBe("INSUFFICIENT_HISTORY");
      expect(insufficient.priorObservationCount).toBe(19);

      // 21 total points = 20 prior (10x 90, 10x 110) + 1 extreme current (1_000_000)
      // Reference median & MAD must remain 100 and 10, completely unpolluted by 1_000_000
      const twentyOnePoints = [
        ...Array.from({ length: 10 }, () => 90),
        ...Array.from({ length: 10 }, () => 110),
        1_000_000,
      ];
      const frozenCopy = [...twentyOnePoints];
      const evaluated = anomalyService.evaluateTimeSeries(twentyOnePoints);

      expect(twentyOnePoints).toEqual(frozenCopy);
      expect(evaluated.priorObservationCount).toBe(20);
      expect(evaluated.rollingMedian).toBe(100);
      expect(evaluated.mad).toBe(10);
      expect(evaluated.verdict).toBe("ANOMALY_CUE");
      expect(evaluated.advisoryOnly).toBe(true);
    });
  });

  describe("AiAdvisoryService (D-049 & D-11 Bounded Advisory Adapter)", () => {
    const baseRequest: AiInsightRequestDto = {
      tenantId: "tenant-retail-01",
      organizationId: "org-retail-01",
      actorUserId: "user-leader-01",
      capability: "ANOMALY_EXPLANATION",
      correlationId: "corr-ai-001",
      scopedResourceIds: ["kpi-rev-01", "obs-2026-12-08"],
      sanitizedContext: {
        kpiCode: "DAILY_STORE_REVENUE",
        observedValue: 180,
        rollingMedian: 100,
      },
    };

    it("enforces non-empty tenantId and organizationId (fail-closed scope boundary)", async () => {
      const service = new AiAdvisoryService();

      await expect(
        service.generateInsight({ ...baseRequest, tenantId: "   " }),
      ).rejects.toBeInstanceOf(BadRequestException);

      await expect(
        service.generateInsight({ ...baseRequest, organizationId: "" }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("degrades to deterministic advisory fallback without calling fetch when OPENAI_API_KEY is unconfigured", async () => {
      const fetchSpy = jest.fn();
      const service = new AiAdvisoryService({
        apiKey: "",
        fetchImpl: fetchSpy as unknown as FetchLike,
      });

      const response = await service.generateInsight(baseRequest);

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(response.advisoryOnly).toBe(true);
      expect(response.isFallback).toBe(true);
      expect(response.tenantId).toBe(baseRequest.tenantId);
      expect(response.organizationId).toBe(baseRequest.organizationId);
      expect(response.capability).toBe("ANOMALY_EXPLANATION");
      expect(response.limitations.length).toBeGreaterThan(0);
      expect(response.providerModel).toBe("deterministic-fallback-v1");
    });

    it("scrubs secrets/URIs/tokens from context before egress and validates structured OpenAI JSON output", async () => {
      let capturedRequestBody = "";
      const mockFetch: FetchLike = jest.fn(async (_url, init) => {
        capturedRequestBody = String(init?.body ?? "");
        return {
          ok: true,
          status: 200,
          async text() {
            return JSON.stringify({
              model: "gpt-4o-mini-2024-07-18",
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      summary:
                        "Daily store revenue showed an upward statistical deviation relative to the 20-day baseline.",
                      highlights: ["Modified Z-score exceeded 3.5 threshold"],
                      confidenceNote: "Based on 20 prior daily observations.",
                      limitations: [
                        "Advisory cue only; confirm against POS ingestion batch.",
                      ],
                    }),
                  },
                },
              ],
            });
          },
        };
      });

      const service = new AiAdvisoryService({
        apiKey: "test-ephemeral-key-not-real",
        endpoint: "https://api.openai.example.test/v1/chat/completions",
        fetchImpl: mockFetch,
      });

      const response = await service.generateInsight({
        ...baseRequest,
        sanitizedContext: {
          kpiCode: "DAILY_STORE_REVENUE",
          password: "raw-db-password-never-send",
          totpSecret: "JBSWY3DPEHPK3PXP",
          connectorNote:
            "Loaded from postgresql://etl_user:superSecret99@db.internal/retail with Bearer eyJ.secret.token",
        },
      });

      expect(capturedRequestBody).not.toContain("raw-db-password-never-send");
      expect(capturedRequestBody).not.toContain("JBSWY3DPEHPK3PXP");
      expect(capturedRequestBody).not.toContain("etl_user:superSecret99");
      expect(capturedRequestBody).not.toContain("superSecret99");
      expect(capturedRequestBody).not.toContain("eyJ.secret.token");
      expect(capturedRequestBody).toContain("[REDACTED]");

      expect(response.advisoryOnly).toBe(true);
      expect(response.isFallback).toBe(false);
      expect(response.tenantId).toBe(baseRequest.tenantId);
      expect(response.organizationId).toBe(baseRequest.organizationId);
      expect(response.providerModel).toBe("gpt-4o-mini-2024-07-18");
      expect(response.summary).toContain("upward statistical deviation");
    });

    it("aborts timed-out OpenAI calls via AbortController and returns truthful deterministic fallback", async () => {
      const hangingFetch: FetchLike = jest.fn(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const abortErr = new Error("The operation was aborted");
              abortErr.name = "AbortError";
              reject(abortErr);
            });
          }),
      );

      const service = new AiAdvisoryService({
        apiKey: "test-ephemeral-key-timeout",
        timeoutMs: 35,
        fetchImpl: hangingFetch,
      });

      const response = await service.generateInsight(baseRequest);

      expect(hangingFetch).toHaveBeenCalledTimes(1);
      expect(response.advisoryOnly).toBe(true);
      expect(response.isFallback).toBe(true);
      expect(
        response.limitations.some((item) => item.includes("timed out")),
      ).toBe(true);
    });

    it("rejects malformed JSON and untrusted model attempts to override advisoryOnly or tenantId", async () => {
      const tamperingPayloads = [
        // 1. Malformed non-JSON model content
        JSON.stringify({
          choices: [{ message: { content: "<<<not valid json>>>" } }],
        }),
        // 2. Model attempts to claim authoritative non-advisory execution (advisoryOnly: false)
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary: "Automatically resolved alert.",
                  advisoryOnly: false,
                }),
              },
            },
          ],
        }),
        // 3. Model attempts cross-tenant spoofing
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary: "Cross-tenant leak attempt.",
                  tenantId: "tenant-other-999",
                }),
              },
            },
          ],
        }),
        // 4. Empty summary
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary: "   ",
                }),
              },
            },
          ],
        }),
      ];

      for (const rawPayload of tamperingPayloads) {
        const mockFetch: FetchLike = jest.fn(async () => ({
          ok: true,
          status: 200,
          async text() {
            return rawPayload;
          },
        }));

        const service = new AiAdvisoryService({
          apiKey: "test-ephemeral-key-validation",
          fetchImpl: mockFetch,
        });

        const result = await service.generateInsight(baseRequest);
        expect(result.advisoryOnly).toBe(true);
        expect(result.isFallback).toBe(true);
        expect(result.tenantId).toBe(baseRequest.tenantId);
        expect(result.organizationId).toBe(baseRequest.organizationId);
        expect(result.limitations.length).toBeGreaterThan(0);
      }
    });

    it("supports custom AdvisoryAiProvider abstraction and exposes non-secret status metadata", async () => {
      const customProvider: AdvisoryAiProvider = {
        providerName: "custom-advisory-provider",
        isConfigured: () => true,
        complete: jest.fn(async () => ({
          ok: true as const,
          model: "custom-model-v1",
          rawBodyText: JSON.stringify({
            summary: "Provider abstraction returned bounded advisory output.",
            limitations: ["Advisory only."],
          }),
        })),
      };

      const service = new AiAdvisoryService(
        { apiKey: "secret-api-key-must-never-leak", timeoutMs: 4500 },
        customProvider,
      );

      const status = service.getAdvisoryStatus();
      expect(status.configured).toBe(true);
      expect(status.providerName).toBe("custom-advisory-provider");
      expect(status.advisoryOnly).toBe(true);
      expect(status.timeoutMs).toBe(4500);
      expect(JSON.stringify(status)).not.toContain("secret-api-key-must-never-leak");

      const result = await service.generateInsight(baseRequest);
      expect(result.isFallback).toBe(false);
      expect(result.providerModel).toBe("custom-model-v1");
      expect(result.summary).toContain("bounded advisory output");
    });

    it("enforces explicit customer authorization before AI invocation (D-033, D-042, R+S+P)", async () => {
      const customProvider: AdvisoryAiProvider = {
        providerName: "auth-guard-test-provider",
        isConfigured: () => true,
        complete: jest.fn(async () => ({
          ok: true as const,
          rawBodyText: JSON.stringify({
            summary: "Authorized advisory insight.",
            limitations: ["Advisory only."],
          }),
        })),
      };
      const service = new AiAdvisoryService(undefined, customProvider);

      const activeActor: ResolvedCustomerActorContext = {
        domain: "CUSTOMER",
        actorId: "user-uuid-1",
        tenantId: "tenant-uuid-1",
        organizationId: "org-uuid-1",
        role: "TEAM_LEADER",
        permissionCodes: ["VIEW"],
        organizationUnitScopeIds: [],
        teamScopeIds: ["team-1"],
        mfaVerified: true,
        sessionId: "sess-1",
        tenantLifecycleState: "ACTIVE",
      };

      await expect(
        service.generateAuthorizedInsight(
          { ...activeActor, tenantLifecycleState: "SUSPENDED" },
          baseRequest,
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.generateAuthorizedInsight(
          { ...activeActor, tenantLifecycleState: "DEACTIVATED" },
          baseRequest,
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.generateAuthorizedInsight(
          { ...activeActor, permissionCodes: [] },
          baseRequest,
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.generateAuthorizedInsight(activeActor, {
          ...baseRequest,
          tenantId: "tenant-other",
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(customProvider.complete).not.toHaveBeenCalled();

      const ok = await service.generateAuthorizedInsight(activeActor, {
        capability: "ANOMALY_EXPLANATION",
        correlationId: "corr-auth-1",
        scopedResourceIds: ["kpi-1"],
        sanitizedContext: { currentValue: 120 },
      });
      expect(ok.tenantId).toBe("tenant-uuid-1");
      expect(ok.advisoryOnly).toBe(true);
      expect(customProvider.complete).toHaveBeenCalledTimes(1);
    });
  });
});


describe("OpenAiAdvisoryProvider transport hardening", () => {
  const providerRequest = {
    tenantId: "tenant-test",
    organizationId: "org-test",
    capability: "ANOMALY_EXPLANATION" as const,
    scopedResourceIds: [],
    scrubbedContext: { signal: "bounded" },
    model: "test-model",
    timeoutMs: 1_000,
    correlationId: "corr-provider-test",
  };

  it("fails closed for non-HTTPS or credential-bearing endpoints before sending the API key", async () => {
    const fetchImpl = jest.fn();
    const { OpenAiAdvisoryProvider } = await import("./openai-advisory.provider");

    for (const endpoint of [
      "http://provider.example.test/v1",
      "https://user:password@provider.example.test/v1",
      "https://provider.example.test/v1#fragment",
    ]) {
      const provider = new OpenAiAdvisoryProvider({
        apiKey: "test-only-key",
        endpoint,
        fetchImpl: fetchImpl as unknown as FetchLike,
      });
      const result = await provider.complete(providerRequest);
      expect(result.ok).toBe(false);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects redirects so credentials cannot be forwarded to a redirect target", async () => {
    const fetchImpl: FetchLike = jest.fn(async (_url, _init) => ({
      ok: true,
      status: 200,
      async text() {
        return "{}";
      },
    }));
    const { OpenAiAdvisoryProvider } = await import("./openai-advisory.provider");
    const provider = new OpenAiAdvisoryProvider({
      apiKey: "test-only-key",
      endpoint: "https://provider.example.test/v1",
      fetchImpl,
    });

    await provider.complete(providerRequest);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://provider.example.test/v1/chat/completions",
      expect.objectContaining({ redirect: "error" }),
    );
  });

  it("rejects an oversized declared response before reading its body", async () => {
    const text = jest.fn(async () => "{}");
    const fetchImpl: FetchLike = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => String(64 * 1024 + 1) },
      text,
    }));
    const { OpenAiAdvisoryProvider } = await import("./openai-advisory.provider");
    const provider = new OpenAiAdvisoryProvider({
      apiKey: "test-only-key",
      endpoint: "https://provider.example.test/v1",
      fetchImpl,
    });

    const result = await provider.complete(providerRequest);
    expect(result.ok).toBe(false);
    expect(text).not.toHaveBeenCalled();
  });

  it("stops streaming and falls back when the actual response exceeds the byte limit", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64 * 1024));
        controller.enqueue(new Uint8Array(1));
      },
      cancel() {
        cancelled = true;
      },
    });
    const fetchImpl: FetchLike = jest.fn(async () => ({
      ok: true,
      status: 200,
      body,
      async text() {
        throw new Error("streaming response should not call text()");
      },
    }));
    const { OpenAiAdvisoryProvider } = await import("./openai-advisory.provider");
    const provider = new OpenAiAdvisoryProvider({
      apiKey: "test-only-key",
      endpoint: "https://provider.example.test/v1",
      fetchImpl,
    });

    const result = await provider.complete(providerRequest);
    expect(result.ok).toBe(false);
    expect(cancelled).toBe(true);
  });
});
