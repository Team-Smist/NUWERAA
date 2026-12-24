import { BadRequestException } from "@nestjs/common";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

const REF_PREFIX = "dscred:v1:";
const REF_UUID_RX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CREDENTIAL_KEY_RX = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const ENVELOPE_VERSION = 1;
const AAD_CONTEXT = "nuweraa:data-source-credential:v1";
const MAX_CREDENTIAL_ENTRIES = 20;
const MAX_CREDENTIAL_VALUE_LENGTH = 512;
const MAX_CREDENTIAL_BYTES = 4_096;
const DEV_FALLBACK_KEY_MATERIAL =
  "nuweraa-non-prod-dev-data-source-credential-key-v1.7-do-not-use-in-prod";

interface StoredCredentialEnvelope {
  readonly v: 1;
  readonly iv: string;
  readonly tag: string;
  readonly ciphertext: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Validates a credential payload without echoing any secret value in errors.
 * Returns a plain string-only credential map.
 */
export function validateCredentialPayload(
  input: unknown,
): Record<string, string> {
  if (!isPlainRecord(input)) {
    throw new BadRequestException(
      "credentials must be a plain object of credential names to secret strings.",
    );
  }
  const keys = Object.keys(input);
  if (keys.length === 0) {
    throw new BadRequestException("credentials must contain at least one entry.");
  }
  if (keys.length > MAX_CREDENTIAL_ENTRIES) {
    throw new BadRequestException(
      `credentials may contain at most ${MAX_CREDENTIAL_ENTRIES} entries.`,
    );
  }
  const normalized: Record<string, string> = {};
  let serializedLength = 0;
  for (const key of keys) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new BadRequestException("credentials contains a prohibited field name.");
    }
    if (!CREDENTIAL_KEY_RX.test(key)) {
      throw new BadRequestException(
        "credentials contains an invalid credential name (use letters, digits, underscore, dot, or hyphen; max 64 chars).",
      );
    }
    const value = input[key];
    if (
      typeof value !== "string" ||
      value.length === 0 ||
      value.trim().length === 0 ||
      value.length > MAX_CREDENTIAL_VALUE_LENGTH
    ) {
      throw new BadRequestException(
        `Credential "${key}" must be a non-empty string of at most ${MAX_CREDENTIAL_VALUE_LENGTH} characters.`,
      );
    }
    serializedLength += key.length + value.length;
    normalized[key] = value;
  }
  if (serializedLength > MAX_CREDENTIAL_BYTES) {
    throw new BadRequestException(
      `credentials payload exceeds the maximum size of ${MAX_CREDENTIAL_BYTES} bytes.`,
    );
  }
  return normalized;
}

function resolveCredentialKey(): Buffer {
  const dedicated = process.env.NUWERAA_DATA_SOURCE_CREDENTIAL_KEY?.trim();
  const production = process.env.NODE_ENV === "production";
  const configured = production
    ? dedicated
    : dedicated || process.env.NUWERAA_MFA_ENCRYPTION_KEY?.trim();
  if (configured && configured.length >= 16) {
    return createHash("sha256")
      .update(`${AAD_CONTEXT}:key:${configured}`, "utf8")
      .digest();
  }
  if (production) {
    throw new Error(
      "Fatal: NUWERAA_DATA_SOURCE_CREDENTIAL_KEY is required in production.",
    );
  }
  return createHash("sha256")
    .update(`${AAD_CONTEXT}:key:${DEV_FALLBACK_KEY_MATERIAL}`, "utf8")
    .digest();
}

function resolveCredentialDirectory(): string {
  const configured = process.env.NUWERAA_DATA_SOURCE_SECRET_DIR?.trim();
  if (configured) return resolve(configured);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Fatal: NUWERAA_DATA_SOURCE_SECRET_DIR is required in production.",
    );
  }
  return resolve(process.cwd(), ".data", "data-source-credentials");
}

function credentialFilePath(ref: string): { readonly ref: string; readonly filePath: string } {
  if (typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) {
    throw new Error("Invalid data source credential reference.");
  }
  const id = ref.slice(REF_PREFIX.length);
  if (!REF_UUID_RX.test(id)) {
    throw new Error("Invalid data source credential reference.");
  }
  const directory = resolveCredentialDirectory();
  const filePath = resolve(directory, `${id.toLowerCase()}.cred`);
  if (!filePath.startsWith(`${directory}${sep}`)) {
    throw new Error("Invalid data source credential path.");
  }
  return { ref, filePath };
}

function buildAad(sourceId: string, organizationId: string): Buffer {
  return Buffer.from(`${AAD_CONTEXT}:${sourceId}:${organizationId}`, "utf8");
}

/**
 * Encrypts credentials with AES-256-GCM and writes them to the approved local
 * secret boundary directory (mode 0700 directory, 0600 file). Returns only an
 * opaque reference (`dscred:v1:<uuid>`) persisted on the DataSource row.
 */
export async function sealDataSourceCredential(params: {
  readonly sourceId: string;
  readonly organizationId: string;
  readonly credentials: Record<string, string>;
}): Promise<string> {
  const ref = `${REF_PREFIX}${randomUUID()}`;
  const { filePath } = credentialFilePath(ref);
  const directory = resolveCredentialDirectory();
  const key = resolveCredentialKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(buildAad(params.sourceId, params.organizationId));
  const plaintext = JSON.stringify({
    sourceId: params.sourceId,
    organizationId: params.organizationId,
    credentials: params.credentials,
  });
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const envelope: StoredCredentialEnvelope = {
    v: ENVELOPE_VERSION,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
  };

  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700).catch(() => undefined);
  const tempPath = `${filePath}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    await writeFile(tempPath, JSON.stringify(envelope), {
      encoding: "utf8",
      mode: 0o600,
    });
    await chmod(tempPath, 0o600);
    await rename(tempPath, filePath);
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => undefined);
    throw error;
  }
  await chmod(filePath, 0o600).catch(() => undefined);
  return ref;
}

/**
 * Reads and decrypts a stored credential. Never call this from API response
 * paths; it exists for connector execution and verification tests only.
 */
export async function unsealDataSourceCredential(
  ref: string,
  expected: { readonly sourceId: string; readonly organizationId: string },
): Promise<Record<string, string>> {
  const { filePath } = credentialFilePath(ref);
  const raw = await readFile(filePath, "utf8");
  const envelope = JSON.parse(raw) as Partial<StoredCredentialEnvelope>;
  if (
    envelope.v !== ENVELOPE_VERSION ||
    typeof envelope.iv !== "string" ||
    typeof envelope.tag !== "string" ||
    typeof envelope.ciphertext !== "string"
  ) {
    throw new Error("Stored data source credential envelope is invalid.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    resolveCredentialKey(),
    Buffer.from(envelope.iv, "base64url"),
  );
  decipher.setAAD(buildAad(expected.sourceId, expected.organizationId));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const parsed = JSON.parse(plaintext) as {
    sourceId?: string;
    organizationId?: string;
    credentials?: unknown;
  };
  if (
    parsed.sourceId !== expected.sourceId ||
    parsed.organizationId !== expected.organizationId ||
    !isPlainRecord(parsed.credentials)
  ) {
    throw new Error("Stored data source credential binding mismatch.");
  }
  const credentials: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.credentials)) {
    if (typeof value !== "string") {
      throw new Error("Stored data source credential payload is invalid.");
    }
    credentials[key] = value;
  }
  return credentials;
}

export async function removeDataSourceCredential(ref: string): Promise<void> {
  const { filePath } = credentialFilePath(ref);
  await rm(filePath, { force: true });
}

export function isDataSourceCredentialRef(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith(REF_PREFIX) &&
    REF_UUID_RX.test(value.slice(REF_PREFIX.length))
  );
}

export const DATA_SOURCE_CREDENTIAL_REF_PREFIX = REF_PREFIX;
