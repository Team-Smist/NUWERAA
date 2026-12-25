import {
  CUSTOMER_SESSION_COOKIE_NAME,
  PLATFORM_SESSION_COOKIE_NAME,
} from "@nuweraa/shared";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { AuthHttpException } from "./auth.exception";

export const CUSTOMER_SESSION_TOKEN_PREFIX = "cst_" as const;
export const PLATFORM_SESSION_TOKEN_PREFIX = "plt_" as const;
export const CUSTOMER_PRE_MFA_TOKEN_PREFIX = "mfa_cst." as const;
export const PLATFORM_PRE_MFA_TOKEN_PREFIX = "mfa_plt." as const;

export const PRE_MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
export const RECOVERY_CODE_COUNT = 8;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 32 * 1024 * 1024;

const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const DEV_FALLBACK_MFA_KEY_MATERIAL =
  "nuweraa-non-prod-dev-mfa-encryption-key-v1.7-do-not-use-in-prod";
const DEV_FALLBACK_CHALLENGE_SECRET =
  "nuweraa-non-prod-dev-mfa-challenge-hmac-secret-v1.7";

/* -------------------------------------------------------------------------- */
/* Password Policy & scrypt Credential Hashing                                */
/* -------------------------------------------------------------------------- */

export interface PasswordValidationResult {
  readonly valid: boolean;
  readonly violations: readonly string[];
}

export function validatePasswordStrength(password: string): PasswordValidationResult {
  const violations: string[] = [];
  if (typeof password !== "string" || password.length < 12) {
    violations.push("Password must be at least 12 characters long.");
  }
  if (typeof password !== "string" || password.length > 256) {
    violations.push("Password must not exceed 256 characters.");
  }
  if (typeof password === "string") {
    if (!/[A-Z]/.test(password)) {
      violations.push("Password must include at least one uppercase letter.");
    }
    if (!/[a-z]/.test(password)) {
      violations.push("Password must include at least one lowercase letter.");
    }
    if (!/[0-9]/.test(password)) {
      violations.push("Password must include at least one digit.");
    }
    if (!/[^A-Za-z0-9\s]/.test(password)) {
      violations.push("Password must include at least one symbol character.");
    }
  }
  return {
    valid: violations.length === 0,
    violations,
  };
}

export function assertStrongPassword(password: string, traceId?: string): void {
  const check = validatePasswordStrength(password);
  if (!check.valid) {
    throw new AuthHttpException(
      "PASSWORD_POLICY_VIOLATION",
      "Password does not satisfy minimum security requirements (>=12 chars, uppercase, lowercase, digit, symbol).",
      {
        status: 400,
        traceId,
        details: { violations: check.violations },
      },
    );
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    n < 1024 ||
    n > 65536 ||
    r < 1 ||
    r > 32 ||
    p < 1 ||
    p > 16
  ) {
    return false;
  }
  try {
    const salt = Buffer.from(parts[4], "base64url");
    const expected = Buffer.from(parts[5], "base64url");
    if (salt.length < 16 || expected.length < 32) {
      return false;
    }
    const derived = scryptSync(password, salt, expected.length, {
      N: n,
      r,
      p,
      maxmem: SCRYPT_MAXMEM,
    });
    return (
      derived.length === expected.length && timingSafeEqual(derived, expected)
    );
  } catch {
    return false;
  }
}

export function verifySecretConstantTime(
  provided: string,
  expected: string,
): boolean {
  if (
    typeof provided !== "string" ||
    typeof expected !== "string" ||
    expected.length === 0
  ) {
    return false;
  }
  const providedDigest = createHash("sha256").update(provided, "utf8").digest();
  const expectedDigest = createHash("sha256").update(expected, "utf8").digest();
  return (
    provided.length === expected.length &&
    timingSafeEqual(providedDigest, expectedDigest)
  );
}

/* -------------------------------------------------------------------------- */
/* AES-256-GCM Encryption at Rest for TOTP Shared Seeds                       */
/* -------------------------------------------------------------------------- */

function resolveMfaEncryptionKey(): Buffer {
  const configured = process.env.NUWERAA_MFA_ENCRYPTION_KEY?.trim();
  if (configured && configured.length >= 16) {
    if (/^[0-9a-f]{64}$/i.test(configured)) {
      return Buffer.from(configured, "hex");
    }
    return createHash("sha256").update(configured, "utf8").digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Fatal: NUWERAA_MFA_ENCRYPTION_KEY is required in production.",
    );
  }
  return createHash("sha256")
    .update(DEV_FALLBACK_MFA_KEY_MATERIAL, "utf8")
    .digest();
}

/**
- Binary envelope stored in `encryptedSecret` (`Bytes` / `ByteA`):
- `[version=1 (1B)] [iv (12B)] [authTag (16B)] [ciphertext (NB)]`
 */
export function encryptTotpSecret(plaintextBase32Secret: string): Uint8Array {
  const key = resolveMfaEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("nuweraa:totp:v1", "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(plaintextBase32Secret, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const packed = Buffer.concat([Buffer.from([0x01]), iv, authTag, ciphertext]);
  return new Uint8Array(packed);
}

export function decryptTotpSecret(encryptedBytes: Uint8Array | Buffer): string {
  const buf = Buffer.from(encryptedBytes);
  if (buf.length < 1 + 12 + 16 + 8 || buf[0] !== 0x01) {
    throw new Error("Invalid encrypted MFA secret envelope.");
  }
  const key = resolveMfaEncryptionKey();
  const iv = buf.subarray(1, 13);
  const authTag = buf.subarray(13, 29);
  const ciphertext = buf.subarray(29);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from("nuweraa:totp:v1", "utf8"));
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/* -------------------------------------------------------------------------- */
/* Single-Use Recovery Codes (`XXXX-XXXX`) & Opaque Token Hashing             */
/* -------------------------------------------------------------------------- */

export function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, "");
}

export function hashRecoveryCode(rawCode: string): string {
  const normalized = normalizeRecoveryCode(rawCode);
  return createHash("sha256")
    .update(`nuweraa:recovery-code:v1:${normalized}`, "utf8")
    .digest("hex");
}

export function generateRecoveryCodes(
  count: number = RECOVERY_CODE_COUNT,
): { readonly plaintextCodes: readonly string[]; readonly codeHashes: readonly string[] } {
  const plaintextCodes: string[] = [];
  const codeHashes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(8);
    let chars = "";
    for (let j = 0; j < 8; j += 1) {
      chars += RECOVERY_CODE_ALPHABET[bytes[j]! % RECOVERY_CODE_ALPHABET.length];
    }
    const formatted = `${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
    plaintextCodes.push(formatted);
    codeHashes.push(hashRecoveryCode(formatted));
  }
  return { plaintextCodes, codeHashes };
}

export function hashOpaqueToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function generateOpaqueSessionToken(
  domain: "CUSTOMER" | "PLATFORM",
): { readonly rawToken: string; readonly tokenHash: string } {
  const prefix =
    domain === "CUSTOMER"
      ? CUSTOMER_SESSION_TOKEN_PREFIX
      : PLATFORM_SESSION_TOKEN_PREFIX;
  const rawToken = `${prefix}${randomBytes(32).toString("hex")}`;
  return {
    rawToken,
    tokenHash: hashOpaqueToken(rawToken),
  };
}

export function generateOpaqueWorkflowToken(
  prefix: "cinv_" | "pinv_" | "rec_",
): { readonly rawToken: string; readonly tokenHash: string } {
  const rawToken = `${prefix}${randomBytes(32).toString("hex")}`;
  return {
    rawToken,
    tokenHash: hashOpaqueToken(rawToken),
  };
}

/* -------------------------------------------------------------------------- */
/* Short-Lived 5-Minute Pre-MFA Challenge Tokens                              */
/* -------------------------------------------------------------------------- */

export type PreMfaChallengePurpose = "MFA_ENROLL" | "MFA_CHALLENGE";

export interface PreMfaChallengeClaims {
  readonly jti: string;
  readonly domain: "CUSTOMER" | "PLATFORM";
  readonly actorId: string;
  readonly purpose: PreMfaChallengePurpose;
  readonly iat: number;
  readonly exp: number;
}

const consumedPreMfaChallengeJtis = new Map<string, number>();

function resolveChallengeHmacKey(): Buffer {
  const configured =
    process.env.NUWERAA_AUTH_CHALLENGE_SECRET?.trim() ||
    process.env.NUWERAA_MFA_ENCRYPTION_KEY?.trim();
  if (configured && configured.length >= 16) {
    return createHash("sha256")
      .update(`challenge:${configured}`, "utf8")
      .digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Fatal: NUWERAA_AUTH_CHALLENGE_SECRET or NUWERAA_MFA_ENCRYPTION_KEY is required in production.",
    );
  }
  return createHash("sha256")
    .update(DEV_FALLBACK_CHALLENGE_SECRET, "utf8")
    .digest();
}

function pruneConsumedChallenges(nowMs: number): void {
  for (const [jti, expMs] of consumedPreMfaChallengeJtis.entries()) {
    if (expMs <= nowMs) {
      consumedPreMfaChallengeJtis.delete(jti);
    }
  }
}

export function issuePreMfaChallengeToken(params: {
  readonly domain: "CUSTOMER" | "PLATFORM";
  readonly actorId: string;
  readonly purpose: PreMfaChallengePurpose;
  readonly nowMs?: number;
  readonly ttlMs?: number;
}): { readonly challengeToken: string; readonly challengeExpiresAt: string; readonly jti: string } {
  const nowMs = params.nowMs ?? Date.now();
  const expMs = nowMs + (params.ttlMs ?? PRE_MFA_CHALLENGE_TTL_MS);
  const claims: PreMfaChallengeClaims = {
    jti: randomUUID(),
    domain: params.domain,
    actorId: params.actorId,
    purpose: params.purpose,
    iat: nowMs,
    exp: expMs,
  };
  const prefix =
    params.domain === "CUSTOMER"
      ? CUSTOMER_PRE_MFA_TOKEN_PREFIX
      : PLATFORM_PRE_MFA_TOKEN_PREFIX;
  const encodedPayload = Buffer.from(JSON.stringify(claims), "utf8").toString(
    "base64url",
  );
  const mac = createHmac("sha256", resolveChallengeHmacKey())
    .update(`${prefix}${encodedPayload}`, "utf8")
    .digest("base64url");
  return {
    challengeToken: `${prefix}${encodedPayload}.${mac}`,
    challengeExpiresAt: new Date(expMs).toISOString(),
    jti: claims.jti,
  };
}

export function inspectPreMfaTokenDomain(
  rawToken: string,
): "CUSTOMER" | "PLATFORM" | null {
  if (typeof rawToken !== "string") {
    return null;
  }
  if (rawToken.startsWith(CUSTOMER_PRE_MFA_TOKEN_PREFIX)) {
    return "CUSTOMER";
  }
  if (rawToken.startsWith(PLATFORM_PRE_MFA_TOKEN_PREFIX)) {
    return "PLATFORM";
  }
  return null;
}

export function verifyPreMfaChallengeToken(
  token: string,
  expectedDomain: "CUSTOMER" | "PLATFORM",
  expectedPurpose?: PreMfaChallengePurpose,
  options: { readonly consume?: boolean; readonly nowMs?: number; readonly traceId?: string } = {},
): PreMfaChallengeClaims {
  const nowMs = options.nowMs ?? Date.now();
  pruneConsumedChallenges(nowMs);

  if (typeof token !== "string" || token.trim().length === 0) {
    throw new AuthHttpException(
      "AUTH_REQUIRED",
      "A valid pre-MFA challenge token is required.",
      { traceId: options.traceId },
    );
  }

  const tokenDomain = inspectPreMfaTokenDomain(token);
  if (tokenDomain && tokenDomain !== expectedDomain) {
    throw new AuthHttpException(
      "IDENTITY_DOMAIN_MISMATCH",
      "Pre-MFA challenge token belongs to a different identity domain.",
      { traceId: options.traceId },
    );
  }

  const expectedPrefix =
    expectedDomain === "CUSTOMER"
      ? CUSTOMER_PRE_MFA_TOKEN_PREFIX
      : PLATFORM_PRE_MFA_TOKEN_PREFIX;
  if (!token.startsWith(expectedPrefix)) {
    throw new AuthHttpException(
      "AUTH_REQUIRED",
      "Malformed pre-MFA challenge token.",
      { traceId: options.traceId },
    );
  }

  const rest = token.slice(expectedPrefix.length);
  const dotIdx = rest.indexOf(".");
  if (dotIdx <= 0 || dotIdx === rest.length - 1) {
    throw new AuthHttpException(
      "AUTH_REQUIRED",
      "Malformed pre-MFA challenge token.",
      { traceId: options.traceId },
    );
  }

  const encodedPayload = rest.slice(0, dotIdx);
  const providedMacStr = rest.slice(dotIdx + 1);
  const expectedMac = createHmac("sha256", resolveChallengeHmacKey())
    .update(`${expectedPrefix}${encodedPayload}`, "utf8")
    .digest();

  let providedMac: Buffer;
  try {
    providedMac = Buffer.from(providedMacStr, "base64url");
  } catch {
    throw new AuthHttpException(
      "AUTH_REQUIRED",
      "Invalid pre-MFA challenge signature.",
      { traceId: options.traceId },
    );
  }

  if (
    providedMac.length !== expectedMac.length ||
    !timingSafeEqual(providedMac, expectedMac)
  ) {
    throw new AuthHttpException(
      "AUTH_REQUIRED",
      "Invalid pre-MFA challenge signature.",
      { traceId: options.traceId },
    );
  }

  let claims: PreMfaChallengeClaims;
  try {
    claims = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as PreMfaChallengeClaims;
  } catch {
    throw new AuthHttpException(
      "AUTH_REQUIRED",
      "Invalid pre-MFA challenge payload.",
      { traceId: options.traceId },
    );
  }

  if (claims.domain !== expectedDomain) {
    throw new AuthHttpException(
      "IDENTITY_DOMAIN_MISMATCH",
      "Pre-MFA challenge token domain mismatch.",
      { traceId: options.traceId },
    );
  }

  if (typeof claims.exp !== "number" || claims.exp <= nowMs) {
    throw new AuthHttpException(
      "SESSION_EXPIRED",
      "Pre-MFA challenge has expired; initiate sign-in again.",
      { traceId: options.traceId },
    );
  }

  if (consumedPreMfaChallengeJtis.has(claims.jti)) {
    throw new AuthHttpException(
      "SESSION_REVOKED",
      "Pre-MFA challenge token has already been used.",
      { traceId: options.traceId },
    );
  }

  if (expectedPurpose && claims.purpose !== expectedPurpose) {
    const code =
      claims.purpose === "MFA_ENROLL"
        ? "MFA_ENROLLMENT_REQUIRED"
        : "MFA_CHALLENGE_REQUIRED";
    throw new AuthHttpException(
      code,
      `Challenge token is only valid for ${claims.purpose}.`,
      { traceId: options.traceId },
    );
  }

  if (options.consume) {
    consumedPreMfaChallengeJtis.set(claims.jti, claims.exp);
  }

  return claims;
}

export function consumePreMfaChallengeJti(jti: string, expMs: number): void {
  consumedPreMfaChallengeJtis.set(jti, expMs);
}

/* -------------------------------------------------------------------------- */
/* HTTP Cookie & Bearer Transport Helpers (`nwr_cust_sid` vs `nwr_plat_sid`)  */
/* -------------------------------------------------------------------------- */

export type CookieSameSiteMode = "Strict" | "Lax" | "None";

function resolveCookieSameSite(
  useSecure: boolean,
  explicit?: CookieSameSiteMode,
): CookieSameSiteMode {
  if (explicit === "Strict" || explicit === "Lax" || explicit === "None") {
    return explicit === "None" && !useSecure ? "Lax" : explicit;
  }
  const configured = process.env.NUWERAA_COOKIE_SAME_SITE?.trim().toLowerCase();
  if (configured === "strict") return "Strict";
  if (configured === "lax") return "Lax";
  if (configured === "none") {
    return useSecure ? "None" : "Lax";
  }
  return useSecure ? "None" : "Lax";
}

export function parseCookieHeader(
  cookieHeader: string | string[] | undefined,
): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const joined = Array.isArray(cookieHeader)
    ? cookieHeader.join("; ")
    : cookieHeader;
  const cookies: Record<string, string> = {};
  for (const segment of joined.split(";")) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(rawVal);
    } catch {
      cookies[name] = rawVal;
    }
  }
  return cookies;
}

export function extractBearerToken(
  authorizationHeader: string | string[] | undefined,
): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const value = Array.isArray(authorizationHeader)
    ? authorizationHeader[0]
    : authorizationHeader;
  if (typeof value !== "string") {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(value.trim());
  return match ? match[1]! : null;
}

export function inspectOpaqueTokenDomain(
  rawToken: string,
): "CUSTOMER" | "PLATFORM" | null {
  if (
    rawToken.startsWith(CUSTOMER_SESSION_TOKEN_PREFIX) ||
    rawToken.startsWith(CUSTOMER_PRE_MFA_TOKEN_PREFIX)
  ) {
    return "CUSTOMER";
  }
  if (
    rawToken.startsWith(PLATFORM_SESSION_TOKEN_PREFIX) ||
    rawToken.startsWith(PLATFORM_PRE_MFA_TOKEN_PREFIX)
  ) {
    return "PLATFORM";
  }
  return null;
}

export function buildSessionSetCookieHeader(params: {
  readonly domain: "CUSTOMER" | "PLATFORM";
  readonly rawToken: string;
  readonly expiresAt: Date;
  readonly secure?: boolean;
  readonly sameSite?: CookieSameSiteMode;
}): string {
  const cookieName =
    params.domain === "CUSTOMER"
      ? CUSTOMER_SESSION_COOKIE_NAME
      : PLATFORM_SESSION_COOKIE_NAME;
  const maxAgeSec = Math.max(
    1,
    Math.floor((params.expiresAt.getTime() - Date.now()) / 1000),
  );
  const useSecure =
    params.secure ?? process.env.NODE_ENV === "production";
  const sameSite = resolveCookieSameSite(useSecure, params.sameSite);
  const parts = [
    `${cookieName}=${encodeURIComponent(params.rawToken)}`,
    "Path=/api/v1",
    "HttpOnly",
    `SameSite=${sameSite}`,
    `Max-Age=${maxAgeSec}`,
    `Expires=${params.expiresAt.toUTCString()}`,
  ];
  if (useSecure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(
  domain: "CUSTOMER" | "PLATFORM",
  secure?: boolean,
  sameSiteOverride?: CookieSameSiteMode,
): string {
  const cookieName =
    domain === "CUSTOMER"
      ? CUSTOMER_SESSION_COOKIE_NAME
      : PLATFORM_SESSION_COOKIE_NAME;
  const useSecure = secure ?? process.env.NODE_ENV === "production";
  const sameSite = resolveCookieSameSite(useSecure, sameSiteOverride);
  const parts = [
    `${cookieName}=`,
    "Path=/api/v1",
    "HttpOnly",
    `SameSite=${sameSite}`,
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (useSecure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/* -------------------------------------------------------------------------- */
/* Sliding-Window Failure Rate Limiter (`429 RATE_LIMITED` after 5 failures)  */
/* -------------------------------------------------------------------------- */

export class SlidingWindowRateLimiter {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly maxFailures: number = 5,
    private readonly windowMs: number = 60_000,
  ) { }

  private compositeKey(bucket: string, subjectKey: string): string {
    return `${bucket}::${subjectKey.trim().toLowerCase()}`;
  }

  private pruneKey(fullKey: string, nowMs: number): number[] {
    const existing = this.failures.get(fullKey);
    if (!existing || existing.length === 0) {
      return [];
    }
    const cutoff = nowMs - this.windowMs;
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.failures.delete(fullKey);
    } else {
      this.failures.set(fullKey, active);
    }
    return active;
  }

  public isRateLimited(
    bucket: string,
    subjectKey: string,
    nowMs: number = Date.now(),
  ): boolean {
    const active = this.pruneKey(this.compositeKey(bucket, subjectKey), nowMs);
    return active.length >= this.maxFailures;
  }

  public assertAllowed(
    bucket: string,
    subjectKey: string,
    traceId?: string,
    nowMs: number = Date.now(),
  ): void {
    if (this.isRateLimited(bucket, subjectKey, nowMs)) {
      throw new AuthHttpException(
        "RATE_LIMITED",
        "Too many failed authentication or verification attempts. Please wait before retrying.",
        { traceId },
      );
    }
  }

  public recordFailure(
    bucket: string,
    subjectKey: string,
    nowMs: number = Date.now(),
  ): number {
    const fullKey = this.compositeKey(bucket, subjectKey);
    const active = this.pruneKey(fullKey, nowMs);
    active.push(nowMs);
    this.failures.set(fullKey, active);
    return active.length;
  }

  public reset(bucket: string, subjectKey: string): void {
    this.failures.delete(this.compositeKey(bucket, subjectKey));
  }

  public clearAll(): void {
    this.failures.clear();
  }
}

export const defaultAuthRateLimiter = new SlidingWindowRateLimiter(5, 60_000);