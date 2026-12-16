import { Injectable } from "@nestjs/common";
import {
  AuditEventWriteInput,
  redactSensitiveValue,
  validateAuditEventEnvelope,
} from "@nuweraa/shared";
import { PrismaService } from "../prisma/prisma.service";
import {
  resolveCorrelationUuid,
  resolveResourceUuid,
} from "./auth.exception";

export interface AuthAuditClientLike {
  readonly auditEvent: {
    create(args: { data: Record<string, unknown> }): Promise<unknown>;
  };
}

@Injectable()
export class AuthAuditService {
  constructor(private readonly prisma: PrismaService) {}

  public async record(
    input: Omit<AuditEventWriteInput, "correlationId" | "resourceId"> & {
      readonly correlationId?: string;
      readonly resourceId?: string | null;
    },
    tx?: AuthAuditClientLike,
  ): Promise<void> {
    const correlationId = resolveCorrelationUuid(input.correlationId);
    const resourceId = resolveResourceUuid(input.resourceId);
    const occurredAtIso = input.occurredAt ?? new Date().toISOString();

    const rawMetadata =
      input.metadata && typeof input.metadata === "object"
        ? { ...input.metadata }
        : {};
    if (
      input.correlationId &&
      input.correlationId !== correlationId
    ) {
      rawMetadata.clientTraceId = String(input.correlationId).slice(0, 128);
    }

    const envelope: AuditEventWriteInput = {
      actorDomain: input.actorDomain,
      actorUserId: input.actorUserId ?? null,
      actorPlatformOperatorId: input.actorPlatformOperatorId ?? null,
      systemActorKey: input.systemActorKey ?? null,
      tenantId: input.tenantId ?? null,
      organizationId: input.organizationId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId,
      outcome: input.outcome,
      reason: input.reason ?? null,
      correlationId,
      occurredAt: occurredAtIso,
      metadata: rawMetadata,
    };

    const validation = validateAuditEventEnvelope(envelope);
    if (!validation.valid) {
      throw new Error(
        `Invalid AuditEvent envelope (${input.action}): ${validation.errors.join("; ")}`,
      );
    }

    const sanitizedMetadata =
      (validation.sanitizedMetadata ??
        (redactSensitiveValue(rawMetadata) as Record<string, unknown>)) ||
      {};

    const target = tx ?? this.prisma;
    await target.auditEvent.create({
      data: {
        actorDomain: envelope.actorDomain,
        actorUserId: envelope.actorUserId ?? null,
        actorPlatformOperatorId: envelope.actorPlatformOperatorId ?? null,
        systemActorKey: envelope.systemActorKey ?? null,
        tenantId: envelope.tenantId ?? null,
        organizationId: envelope.organizationId ?? null,
        action: envelope.action,
        resourceType: envelope.resourceType,
        resourceId,
        outcome: envelope.outcome,
        reason: envelope.reason ?? null,
        correlationId,
        metadata: sanitizedMetadata,
        occurredAt: new Date(occurredAtIso),
      },
    });
  }
}
