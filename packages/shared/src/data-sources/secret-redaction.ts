export const REDACTED_VALUE = "[REDACTED]" as const;
const SENSITIVE_KEY = /(?:password|passwd|secret|token|api[-_]?key|authorization|credential|private[-_]?key|connection[-_]?string)/i;

/**
 * Produces a non-mutating, JSON-safe copy with credential-bearing fields redacted.
 * Apply this only at logging/response boundaries; it is not a secret store or authorization control.
 */
export function redactSensitiveValue(value: unknown): unknown {
  const visited = new WeakMap<object, unknown>();
  const visit = (input: unknown): unknown => {
    if (input === null || typeof input !== "object") return input;
    if (input instanceof Date) return Number.isNaN(input.getTime()) ? "[INVALID_DATE]" : input.toISOString();
    const existing = visited.get(input);
    if (existing !== undefined) return "[CIRCULAR_REFERENCE]";
    if (Array.isArray(input)) {
      const output: unknown[] = [];
      visited.set(input, output);
      for (const item of input) output.push(visit(item));
      return output;
    }
    const output: Record<string, unknown> = {};
    visited.set(input, output);
    for (const [key, nested] of Object.entries(input as Record<string, unknown>)) {
      output[key] = SENSITIVE_KEY.test(key) ? REDACTED_VALUE : visit(nested);
    }
    return output;
  };
  return visit(value);
}
