import assert from "node:assert/strict";
import test from "node:test";
import { REDACTED_VALUE, redactSensitiveValue } from "../packages/shared/dist/index.js";

test("redacts common secrets recursively without changing non-sensitive fields", () => {
  const input = { username: "service-user", password: "do-not-leak", nested: { apiKey: "key", authorization: "Bearer x", region: "lk" } };
  assert.deepEqual(redactSensitiveValue(input), { username: "service-user", password: REDACTED_VALUE, nested: { apiKey: REDACTED_VALUE, authorization: REDACTED_VALUE, region: "lk" } });
  assert.equal(input.password, "do-not-leak");
});

test("redacts credential fields in arrays and handles circular references", () => {
  const input = { entries: [{ accessToken: "secret" }] };
  input.self = input;
  const result = redactSensitiveValue(input);
  assert.equal(result.entries[0].accessToken, REDACTED_VALUE);
  assert.equal(result.self, "[CIRCULAR_REFERENCE]");
});

test("redacts credential references and connection strings", () => {
  assert.deepEqual(redactSensitiveValue({ credentialRef: "vault://ref", connection_string: "postgres://user:pass@db" }), {
    credentialRef: REDACTED_VALUE, connection_string: REDACTED_VALUE,
  });
});

test("redaction converts bigint values to JSON-safe decimal strings", () => {
  const result = redactSensitiveValue({ count: 1n, nested: { total: 9007199254740993n } });
  assert.deepEqual(result, { count: "1", nested: { total: "9007199254740993" } });
  assert.doesNotThrow(() => JSON.stringify(result));
  assert.equal(redactSensitiveValue(12n), "12");
});

test("redaction preserves parsed __proto__ as an own JSON data property", () => {
  const input = JSON.parse('{"__proto__":{"region":"lk"},"password":"secret","ok":1}');
  const result = redactSensitiveValue(input);
  assert.equal(Object.hasOwn(result, "__proto__"), true);
  assert.deepEqual(result.__proto__, { region: "lk" });
  assert.equal(result.password, REDACTED_VALUE);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result)),
    JSON.parse('{"__proto__":{"region":"lk"},"password":"[REDACTED]","ok":1}'),
  );
});
