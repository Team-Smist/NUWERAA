import { redactSensitiveString, redactSensitiveValue } from "./secret-redaction";

/** Removes sensitive configuration keys recursively before logs, diagnostics or API responses. */
export function redactConnectionDetails(value: unknown): unknown {
  return redactSensitiveValue(value);
}

/** Connector errors can contain URLs and credentials; return a bounded, credential-free message. */
export function sanitizeConnectorError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "Connection failed.");
  return redactSensitiveString(message)
    .replace(/(password|secret|token|authorization|api[-_]?key|credential)\s*[=:]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .slice(0, 500);
}
