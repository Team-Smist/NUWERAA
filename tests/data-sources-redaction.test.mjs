import assert from "node:assert/strict";
import test from "node:test";
import { REDACTED_VALUE, redactSensitiveValue } from "../packages/shared/dist/index.js";

test("redacts common secrets recursively without changing non-sensitive fields", () => {
  const input = { username: "service-user", password: "do-not-leak", nested: { apiKey: "key", authorization: "Bearer x", region: "lk" } };
  assert.deepEqual(redactSensitiveValue(input), { username: "service-user", password: REDACTED_VALUE, nested: { apiKey: REDACTED_VALUE, authorization: REDACTED_VALUE, region: "lk" } });
  assert.equal(input.password, "do-not-leak");
});

test("redacts credential fields in arrays and handles circular references", () => {
  const item = { accessToken: "secret" };
  const input = { entries: [item] };
  (input as unknown as { self?: unknown }).self = input;
  const result = redactSensitiveValue(input) as { entries: { accessToken: string }[]; self: string };
  assert.equal(result.entries[0].accessToken, REDACTED_VALUE);
  assert.equal(result.self, "[CIRCULAR_REFERENCE]");
});

test("redacts credential references and connection strings", () => {
  assert.deepEqual(redactSensitiveValue({ credentialRef: "vault://ref", connection_string: "postgres://user:pass@db" }), {
    credentialRef: REDACTED_VALUE, connection_string: REDACTED_VALUE,
  });
});
