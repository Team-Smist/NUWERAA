import assert from "node:assert/strict";
import test from "node:test";
import { applyFieldMapping, validateFieldMappings } from "../packages/shared/dist/index.js";

const fields = [{ fieldName: "energy_kwh", physicalDataType: "NUMBER", nullable: false }];
const variables = [{ code: "ENERGY_KWH", name: "Energy", dataType: "DECIMAL" }];
const mapping = { physicalFieldName: "energy_kwh", semanticVariableCode: "ENERGY_KWH" };

test("mapping validation rejects duplicate physical and semantic targets", () => {
  const result = validateFieldMappings(fields, variables, [mapping, mapping], ["ENERGY_KWH"]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => message.includes("mapped more than once")));
});

test("mapping validation rejects missing required semantic variables", () => {
  const result = validateFieldMappings(fields, variables, [], ["ENERGY_KWH"]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => message.includes("is not mapped")));
});

test("mapping transformations are deterministic and reject non-finite arithmetic", () => {
  assert.equal(applyFieldMapping(" 12 ", { trim: true, multiplier: 2 }), 24);
  assert.throws(() => applyFieldMapping("12", { multiplier: Number.POSITIVE_INFINITY }));
  assert.throws(() => applyFieldMapping("not-a-number", { multiplier: 2 }));
});
