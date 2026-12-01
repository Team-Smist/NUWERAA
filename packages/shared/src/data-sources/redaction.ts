const SECRET_KEY = /password|secret|token|authorization|api[-_]?key|credential/i;

/** Removes sensitive configuration keys recursively before logs, diagnostics or API responses. */
export function redactConnectionDetails(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactConnectionDetails);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, nested]) => [key, SECRET_KEY.test(key) ? "[REDACTED]" : redactConnectionDetails(nested)]));
}

/** Connector errors can contain URLs and credentials; return a bounded, credential-free message. */
export function sanitizeConnectorError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "Connection failed.");
  return message.replace(/(password|secret|token|authorization|api[-_]?key|credential)\s*[=:]\s*[^\s,;]+/gi, "$1=[REDACTED]").slice(0, 500);
}
