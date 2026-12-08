/**
 * Shared Advisory AI Adapter & Deterministic Anomaly-Cue Contracts (`D-11`, `D-048`, `D-049`).
 * AI is strictly advisory (`advisoryOnly: true`) and never mutates KPI truth, permissions,
 * transfers, alerts, or tenant lifecycle state.
 */
import { redactSensitiveValue } from "../data-sources/secret-redaction";

export const AI_CAPABILITY_TYPES = [
  "DASHBOARD_SUMMARY",
  "KPI_EXPLANATION",
  "ROOT_CAUSE_HYPOTHESIS",
  "ANOMALY_EXPLANATION",
  "HIERARCHY_DRAFT",
] as const;
export type AiCapabilityType = (typeof AI_CAPABILITY_TYPES)[number];

/** D-048: Rolling median + MAD anomaly-cue parameters (strictly advisory). */
export const ANOMALY_DETECTION_POLICY = {
  method: "ROLLING_MEDIAN_MAD",
  minimumPriorObservations: 20,
  modifiedZScoreThreshold: 3.5,
  excludeCurrentObservation: true,
  advisoryOnly: true,
} as const;

export interface AiInsightRequestDto {
  readonly tenantId: string;
  readonly organizationId: string;
  readonly actorUserId: string;
  readonly capability: AiCapabilityType;
  readonly correlationId: string;
  readonly scopedResourceIds: readonly string[];
  readonly sanitizedContext: Readonly<Record<string, unknown>>;
  readonly promptVersion?: string;
}

export interface AiInsightResponseDto {
  readonly requestId: string;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly capability: AiCapabilityType;
  readonly summary: string;
  readonly highlights?: readonly string[];
  readonly confidenceNote?: string;
  readonly advisoryOnly: true;
  readonly isFallback: boolean;
  readonly limitations: readonly string[];
  readonly providerModel: string;
  readonly promptVersion: string;
  readonly generatedAt: string;
}

export interface AdvisoryAiValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export function sanitizeAiContextPayload(
  rawContext: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return redactSensitiveValue(rawContext) as Readonly<Record<string, unknown>>;
}

export function validateAdvisoryAiResponse(
  response: AiInsightResponseDto,
  expectedTenantId: string,
  expectedOrganizationId: string,
): AdvisoryAiValidationResult {
  const errors: string[] = [];
  if (!response || typeof response !== "object") {
    return { valid: false, errors: ["AI response must be an object."] };
  }
  if ((response as { advisoryOnly?: unknown }).advisoryOnly !== true) {
    errors.push("AI response must enforce advisoryOnly: true (D-049).");
  }
  if (!response.tenantId || response.tenantId !== expectedTenantId) {
    errors.push("AI response tenantId does not match the authorized request tenantId.");
  }
  if (!response.organizationId || response.organizationId !== expectedOrganizationId) {
    errors.push("AI response organizationId does not match the authorized request organizationId.");
  }
  if (!(AI_CAPABILITY_TYPES as readonly string[]).includes(response.capability)) {
    errors.push("AI response capability is not an approved MVP capability.");
  }
  if (typeof response.isFallback !== "boolean") {
    errors.push("AI response isFallback must be a boolean.");
  }
  if (!Array.isArray(response.limitations) || response.limitations.some((item) => typeof item !== "string")) {
    errors.push("AI response limitations must be an array of strings.");
  } else if (response.isFallback && response.limitations.length === 0) {
    errors.push("Fallback AI responses must disclose at least one limitation.");
  }
  if (typeof response.summary !== "string" || response.summary.trim().length === 0) {
    errors.push("AI response summary must be a non-empty string.");
  }
  return { valid: errors.length === 0, errors };
}
