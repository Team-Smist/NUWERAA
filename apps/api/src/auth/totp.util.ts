import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i]!;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(encoded: string): Buffer {
  const cleaned = encoded
    .trim()
    .toUpperCase()
    .replace(/[\s=-]+/g, "");
  if (cleaned.length === 0) {
    throw new Error("Base32 secret must not be empty.");
  }
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]!);
    if (idx === -1) {
      throw new Error("Invalid Base32 character in TOTP secret.");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Generates a 160-bit (20-byte / 32-character Base32) RFC 6238 TOTP shared secret.
 */
export function generateTotpSecret(byteLength: number = 20): string {
  return encodeBase32(randomBytes(byteLength));
}

export function buildOtpAuthUri(params: {
  readonly issuer?: string;
  readonly accountName: string;
  readonly secret: string;
}): string {
  const issuer = params.issuer ?? "NUWERAA";
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(params.accountName)}`;
  const query = [
    `secret=${encodeURIComponent(params.secret)}`,
    `issuer=${encodeURIComponent(issuer)}`,
    "algorithm=SHA1",
    `digits=${TOTP_DIGITS}`,
    `period=${TOTP_PERIOD_SECONDS}`,
  ].join("&");
  return `otpauth://totp/${label}?${query}`;
}

export function computeTotpStep(timestampMs: number = Date.now()): number {
  return Math.floor(timestampMs / 1000 / TOTP_PERIOD_SECONDS);
}

function generateTotpForStep(keyBytes: Buffer, step: number): string {
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(step / 0x1_0000_0000);
  const low = step >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const digest = createHmac("sha1", keyBytes).update(counterBuf).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);
  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, "0");
}

/**
 * Generates an RFC 6238 HMAC-SHA1 6-digit 30-second TOTP code for `timestampMs`.
 */
export function generateTotpCode(
  base32Secret: string,
  timestampMs: number = Date.now(),
): string {
  const keyBytes = decodeBase32(base32Secret);
  const step = computeTotpStep(timestampMs);
  return generateTotpForStep(keyBytes, step);
}

/**
 * Per-actor monotonic TOTP time-step replay guard (`MFA-T-05`):
 * Stores the highest accepted 30s time-step for `(actorDomain, actorId)` so an accepted
 * 6-digit code (or an older window step) cannot be replayed within the skew window.
 */
const lastAcceptedStepByActor = new Map<string, number>();

export interface VerifyTotpOptions {
  readonly actorDomain: "CUSTOMER" | "PLATFORM";
  readonly actorId: string;
  readonly base32Secret: string;
  readonly code: string;
  readonly nowMs?: number;
  readonly windowSteps?: number;
}

export interface VerifyTotpResult {
  readonly valid: boolean;
  readonly matchedStep?: number;
  readonly reason?: "MALFORMED" | "MISMATCH" | "REPLAYED";
}

export function verifyTotpCode(options: VerifyTotpOptions): VerifyTotpResult {
  if (typeof options.code !== "string") {
    return { valid: false, reason: "MALFORMED" };
  }
  const normalizedCode = options.code.trim();
  if (!/^\d{6}$/.test(normalizedCode)) {
    return { valid: false, reason: "MALFORMED" };
  }

  let keyBytes: Buffer;
  try {
    keyBytes = decodeBase32(options.base32Secret);
  } catch {
    return { valid: false, reason: "MALFORMED" };
  }

  const nowMs = options.nowMs ?? Date.now();
  const currentStep = computeTotpStep(nowMs);
  const windowSteps = options.windowSteps ?? 1;
  const providedBuf = Buffer.from(normalizedCode, "utf8");

  const candidateOffsets: number[] = [0];
  for (let delta = 1; delta <= windowSteps; delta += 1) {
    candidateOffsets.push(-delta, delta);
  }

  let matchedStep: number | null = null;
  for (const offset of candidateOffsets) {
    const step = currentStep + offset;
    if (step < 0) continue;
    const expected = Buffer.from(generateTotpForStep(keyBytes, step), "utf8");
    if (
      expected.length === providedBuf.length &&
      timingSafeEqual(expected, providedBuf)
    ) {
      matchedStep = step;
      break;
    }
  }

  if (matchedStep === null) {
    return { valid: false, reason: "MISMATCH" };
  }

  const actorKey = `${options.actorDomain}:${options.actorId}`;
  const lastStep = lastAcceptedStepByActor.get(actorKey);
  if (lastStep !== undefined && matchedStep <= lastStep) {
    return { valid: false, matchedStep, reason: "REPLAYED" };
  }

  lastAcceptedStepByActor.set(actorKey, matchedStep);
  return { valid: true, matchedStep };
}

export function clearTotpReplayStateForActor(
  actorDomain: "CUSTOMER" | "PLATFORM",
  actorId: string,
): void {
  lastAcceptedStepByActor.delete(`${actorDomain}:${actorId}`);
}

export function clearAllTotpReplayState(): void {
  lastAcceptedStepByActor.clear();
}
