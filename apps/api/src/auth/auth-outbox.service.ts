import { Injectable } from "@nestjs/common";
import * as fs from "node:fs";
import * as path from "node:path";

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
 *
 * For local operator-driven demo walkthroughs only, setting `NUWERAA_AUTH_OUTBOX_DIR`
 * writes each dispatched token to a mode-0600 JSON file in that directory (local
 * mail-catcher equivalent). This sink is disabled in production.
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
    this.persistDevelopmentRecord(record);
  }

  private persistDevelopmentRecord(record: DispatchedAuthTokenRecord): void {
    const outboxDir = process.env.NUWERAA_AUTH_OUTBOX_DIR?.trim();
    if (!outboxDir) return;
    try {
      fs.mkdirSync(outboxDir, { recursive: true });
      const safeKind = record.kind.replace(/[^A-Z0-9_]/gi, "_");
      const safeReference = record.referenceId.replace(/[^a-zA-Z0-9_-]/g, "_");
      const filePath = path.join(outboxDir, `${safeKind}-${safeReference}.json`);
      fs.writeFileSync(
        filePath,
        `${JSON.stringify(record, null, 2)}\n`,
        { encoding: "utf8", mode: 0o600 },
      );
    } catch {
      // Local operator delivery sink is best-effort; authentication must not fail.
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
