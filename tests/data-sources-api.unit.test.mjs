import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { toDataSourceResponse } = require("../apps/api/dist/apps/api/src/data-sources/data-source-response.js");

test("data-source API DTO never exposes connection settings or a secret reference", () => {
  const response = toDataSourceResponse({
    id: "source-1", name: "November Task Report", connectorType: "CSV", lifecycleState: "DRAFT",
    createdAt: new Date("2026-12-01T00:00:00Z"), activatedAt: null, disabledAt: null,
    connectionConfig: { authorization: "Bearer secret", password: "not-for-output" },
    credentialSecretRef: "vault://member02/november-report",
  });

  assert.deepEqual(Object.keys(response).sort(), ["activatedAt", "connectorType", "createdAt", "disabledAt", "id", "lifecycleState", "name"]);
  assert.equal("connectionConfig" in response, false);
  assert.equal("credentialSecretRef" in response, false);
  assert.doesNotMatch(JSON.stringify(response), /secret|vault|password/i);
});
