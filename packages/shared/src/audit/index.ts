/**
 * Shared AuditEvent Contracts & `v1.6.1` Actor/Scope Coherence Validator (`D-04`, `D-044`).
 * Member 04 maintains shared convention/views; Member 01 enforces DB CHECK/FK/triggers;
 * each feature owner emits its own append-only domain facts.
 */
import type { ActorDomain } from "../auth";
import { redactSensitiveValue } from "../data-sources/secret-redaction";

export const AUDIT_OUTCOMES = ["SUCCESS", "DENIED", "FAILED"] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

/**
 * Backwards-compatible AuditEventEnvelope supporting both legacy `actorId`
 * and canonical `v1.6.1` actor-domain identity columns.
 */
export interface AuditEventEnvelope {
  readonly actorDomain: ActorDomain;
  readonly actorId?: string;
  readonly actorUserId?: string | null;
  readonly actorPlatformOperatorId?: string | null;
  readonly systemActorKey?: string | null;
  readonly tenantId?: string | null;
  readonly organizationId?: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId?: string | null;
  readonly occurredAt: string;
  readonly outcome: AuditOutcome;
  readonly reason?: string | null;
  readonly correlationId?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/**
 * Canonical `v1.6.1` AuditEvent write payload (`AUDITEVENT_ACTOR_SCOPE_DECISIONS_v1.6.1.md`).
 */
export interface AuditEventWriteInput {
  readonly actorDomain: ActorDomain;
  readonly actorUserId?: string | null;
  readonly actorPlatformOperatorId?: string | null;
  readonly systemActorKey?: string | null;
  readonly tenantId?: string | null;
  readonly organizationId?: string | null;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId?: string | null;
  readonly outcome: AuditOutcome;
  readonly reason?: string | null;
  readonly correlationId: string;
  readonly occurredAt?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface AuditEventScopeReference {
  /** Authoritative organizationId of the referenced customer `actorUserId`, when verified. */
  readonly actorUserOrganizationId?: string | null;
  /** Authoritative tenantId of the referenced `organizationId`, when verified. */
  readonly organizationTenantId?: string | null;
}

export interface AuditEventValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly sanitizedMetadata?: Readonly<Record<string, unknown>>;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isAbsent(value: unknown): boolean {
  return value === undefined || value === null;
}

/**
 * Validates all `v1.6.1` actor-domain exclusivity and `[tenantId, organizationId]`
 * scope-coherence rules, and produces a secret-redacted metadata copy (`D-044`).
 */
export function validateAuditEventEnvelope(
  input: AuditEventWriteInput | AuditEventEnvelope,
  referenceScope?: AuditEventScopeReference,
): AuditEventValidationResult {
  const errors: string[] = [];

  if (!input || typeof input !== "object") {
    return { valid: false, errors: ["Audit event payload must be an object."] };
  }

  if (
    input.actorDomain !== "CUSTOMER" &&
    input.actorDomain !== "PLATFORM" &&
    input.actorDomain !== "SYSTEM"
  ) {
    errors.push("actorDomain must be CUSTOMER, PLATFORM, or SYSTEM.");
  }

  if (!isNonEmptyString(input.action)) {
    errors.push("action must be a non-empty string.");
  }

  if (!isNonEmptyString(input.resourceType)) {
    errors.push("resourceType must be a non-empty string.");
  }

  if (!(AUDIT_OUTCOMES as readonly string[]).includes(input.outcome)) {
    errors.push("outcome must be SUCCESS, DENIED, or FAILED.");
  }

  if (!isNonEmptyString(input.correlationId)) {
    errors.push("correlationId is required and must be a non-empty string.");
  }

  if (input.reason !== undefined && input.reason !== null && typeof input.reason !== "string") {
    errors.push("reason must be a string when provided.");
  }

  if (input.occurredAt !== undefined) {
    if (!isNonEmptyString(input.occurredAt) || !Number.isFinite(Date.parse(input.occurredAt))) {
      errors.push("occurredAt must be a valid ISO-8601 timestamp.");
    }
  }

  const hasUser = !isAbsent(input.actorUserId);
  const hasPlatformOp = !isAbsent(input.actorPlatformOperatorId);
  const hasSystemKey = !isAbsent(input.systemActorKey);

  if (hasUser && !isNonEmptyString(input.actorUserId)) {
    errors.push("actorUserId must be non-empty when supplied.");
  }
  if (hasPlatformOp && !isNonEmptyString(input.actorPlatformOperatorId)) {
    errors.push("actorPlatformOperatorId must be non-empty when supplied.");
  }
  if (hasSystemKey && !isNonEmptyString(input.systemActorKey)) {
    errors.push("systemActorKey must be non-empty when supplied.");
  }

  const hasTenant = !isAbsent(input.tenantId);
  const hasOrg = !isAbsent(input.organizationId);

  if (hasTenant && !isNonEmptyString(input.tenantId)) {
    errors.push("tenantId must be non-empty when supplied.");
  }
  if (hasOrg && !isNonEmptyString(input.organizationId)) {
    errors.push("organizationId must be non-empty when supplied.");
  }

  // v1.6.1 all-or-none [tenantId, organizationId] scope coherence
  if (hasTenant !== hasOrg) {
    errors.push(
      "tenantId and organizationId must either both be populated (tenant-scoped) or both be null/omitted (global).",
    );
  }

  // v1.6.1 §2 & §3 actor-domain identity exclusivity & scope matrix
  switch (input.actorDomain) {
    case "CUSTOMER": {
      if (!isNonEmptyString(input.actorUserId)) {
        errors.push("CUSTOMER audit events require actorUserId.");
      }
      if (hasPlatformOp) {
        errors.push("CUSTOMER audit events must not populate actorPlatformOperatorId.");
      }
      if (hasSystemKey) {
        errors.push("CUSTOMER audit events must not populate systemActorKey.");
      }
      if (!isNonEmptyString(input.tenantId) || !isNonEmptyString(input.organizationId)) {
        errors.push("CUSTOMER audit events require both tenantId and organizationId.");
      }
      break;
    }
    case "PLATFORM": {
      if (!isNonEmptyString(input.actorPlatformOperatorId)) {
        errors.push("PLATFORM audit events require actorPlatformOperatorId.");
      }
      if (hasUser) {
        errors.push("PLATFORM audit events must not populate actorUserId.");
      }
      if (hasSystemKey) {
        errors.push("PLATFORM audit events must not populate systemActorKey.");
      }
      break;
    }
    case "SYSTEM": {
      if (!isNonEmptyString(input.systemActorKey)) {
        errors.push("SYSTEM audit events require systemActorKey.");
      }
      if (hasPlatformOp) {
        errors.push("SYSTEM audit events must not populate actorPlatformOperatorId.");
      }
      // v1.6.1 §2.3: initiating customer actorUserId is optional on SYSTEM,
      // but when supplied the event MUST be tenant-scoped.
      if (hasUser && (!isNonEmptyString(input.tenantId) || !isNonEmptyString(input.organizationId))) {
        errors.push(
          "SYSTEM audit events with initiating actorUserId require both tenantId and organizationId.",
        );
      }
      break;
    }
  }

  // Cross-reference ownership verification when authoritative references are supplied
  if (
    referenceScope?.actorUserOrganizationId &&
    isNonEmptyString(input.actorUserId) &&
    isNonEmptyString(input.organizationId) &&
    referenceScope.actorUserOrganizationId !== input.organizationId
  ) {
    errors.push("actorUserId does not belong to the event's organizationId.");
  }

  if (
    referenceScope?.organizationTenantId &&
    isNonEmptyString(input.organizationId) &&
    isNonEmptyString(input.tenantId) &&
    referenceScope.organizationTenantId !== input.tenantId
  ) {
    errors.push("organizationId does not belong to the event's tenantId.");
  }

  const sanitizedMetadata =
    input.metadata !== undefined
      ? (redactSensitiveValue(input.metadata) as Readonly<Record<string, unknown>>)
      : undefined;

  return {
    valid: errors.length === 0,
    errors,
    sanitizedMetadata,
  };
}
