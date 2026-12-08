import { Injectable } from "@nestjs/common";

export interface DispatchedAuthTokenRecord {
  readonly kind:
    | "CUSTOMER_INVITATION"
    | "PLATFORM_INVITATION"
    | "CUSTOMER_RECOVERY"
    | "PLATFORM_RECOVERY";
  readonly referenceId: string;
  readonly recipientEmail: string;
  readonly rawToken: string;
  readonly expiresAt: string;
}

/**
 * Out-of-band delivery sink representing email/operator dispatch of single-use
 * invitation and recovery tokens so raw tokens are NEVER returned in HTTP JSON
 * responses, written to logs, or stored in `AuditEvent.metadata` (`DEMO_02` §9).
 * In production (`NODE_ENV === "production"`), in-memory retention is disabled.
 */
@Injectable()
export class AuthOutboxService {
  private readonly records: DispatchedAuthTokenRecord[] = [];

  public enqueue(record: DispatchedAuthTokenRecord): void {
    if (process.env.NODE_ENV === "production") {
      return;
    }
    this.records.push(record);
    if (this.records.length > 500) {
      this.records.shift();
    }
  }

  public consumeLatestForReference(
    referenceId: string,
  ): DispatchedAuthTokenRecord | undefined {
    for (let i = this.records.length - 1; i >= 0; i -= 1) {
      if (this.records[i]?.referenceId === referenceId) {
        return this.records[i];
      }
    }
    return undefined;
  }

  public consumeLatestForEmail(
    kind: DispatchedAuthTokenRecord["kind"],
    recipientEmail: string,
  ): DispatchedAuthTokenRecord | undefined {
    const normalized = recipientEmail.trim().toLowerCase();
    for (let i = this.records.length - 1; i >= 0; i -= 1) {
      const entry = this.records[i];
      if (
        entry &&
        entry.kind === kind &&
        entry.recipientEmail.toLowerCase() === normalized
      ) {
        return entry;
      }
    }
    return undefined;
  }

  public clear(): void {
    this.records.length = 0;
  }
}
