import { Injectable } from "@nestjs/common";
import nodemailer from "nodemailer";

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
    if (process.env.NODE_ENV !== "production") {
      this.records.push(record);
      if (this.records.length > 500) {
        this.records.shift();
      }
    }

    const host = process.env.SMTP_HOST?.trim();
    const username = process.env.SMTP_USERNAME?.trim();
    const password = process.env.SMTP_PASSWORD;
    const from = process.env.SMTP_FROM?.trim();
    const port = Number(process.env.SMTP_PORT ?? 587);
    if (!host || !username || !password || !from || !Number.isInteger(port)) {
      return;
    }

    const isInvitation = record.kind.endsWith("INVITATION");
    const appOrigin = isInvitation
      ? record.kind === "PLATFORM_INVITATION"
        ? process.env.CONTROL_WEB_ORIGIN ?? "http://127.0.0.1:5174"
        : process.env.CUSTOMER_WEB_ORIGIN ?? "http://127.0.0.1:5173"
      : process.env.CONTROL_WEB_ORIGIN ?? "http://127.0.0.1:5174";
    const subject = isInvitation
      ? "Your NUWERAA invitation"
      : "Your NUWERAA account recovery token";
    const action = isInvitation ? "activate your account" : "recover your account";
    const message = [
      `Use the token below to ${action}:`,
      "",
      record.rawToken,
      "",
      `Open NUWERAA: ${appOrigin}`,
      `This token expires at ${record.expiresAt} and can only be used once.`,
      "If you did not expect this message, contact your NUWERAA administrator.",
    ].join("\n");

    const transport = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user: username, pass: password },
    });
    void transport
      .sendMail({ from, to: record.recipientEmail, subject, text: message })
      .catch(() => {
        // Never log SMTP credentials, recipient tokens, or the message body.
        console.error("Auth email delivery failed.");
      })
      .finally(() => transport.close());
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
