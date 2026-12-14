export const REDACTED_VALUE = "[REDACTED]" as const;
const CIRCULAR_REFERENCE = "[CIRCULAR_REFERENCE]" as const;
const SENSITIVE_KEY = /(?:password|passwd|secret|token|api[-_]?key|authorization|credential|private[-_]?key|connection[-_]?string)/i;
/** Non-mutating JSON-safe copy for logging/response boundaries; not a secret store or authorization control. */
export function redactSensitiveValue(value: unknown): unknown {
  const completed = new WeakMap<object, unknown>();
  const active = new WeakSet<object>();
  const visit = (input: unknown): unknown => {
    if (typeof input === "bigint") return input.toString(10);
    if (input === null || typeof input !== "object") return input;
    if (input instanceof Date) return Number.isNaN(input.getTime()) ? "[INVALID_DATE]" : input.toISOString();
    if (active.has(input)) return CIRCULAR_REFERENCE;
    if (completed.has(input)) return completed.get(input);
    active.add(input);
    let output: unknown;
    if (input instanceof Error) {
      output = { name: input.name, message: "[ERROR_MESSAGE_REDACTED]" };
    } else if (input instanceof Map) {
      const entries: unknown[] = [];
      output = entries;
      for (const [key, nested] of input.entries()) {
        const sensitiveKey = typeof key === "string" && SENSITIVE_KEY.test(key);
        entries.push([visit(key), sensitiveKey ? REDACTED_VALUE : visit(nested)]);
      }
    } else if (input instanceof Set) {
      const entries: unknown[] = [];
      output = entries;
      for (const nested of input.values()) entries.push(visit(nested));
    } else if (Array.isArray(input)) {
      const entries: unknown[] = [];
      output = entries;
      for (const nested of input) entries.push(visit(nested));
    } else {
      const record: Record<string, unknown> = {};
      output = record;
      for (const [key, nested] of Object.entries(input as Record<string, unknown>)) {
        Object.defineProperty(record, key, {
          configurable: true,
          enumerable: true,
          writable: true,
          value: SENSITIVE_KEY.test(key) ? REDACTED_VALUE : visit(nested),
        });
      }
    }
    active.delete(input);
    completed.set(input, output);
    return output;
  };
  return visit(value);
}
