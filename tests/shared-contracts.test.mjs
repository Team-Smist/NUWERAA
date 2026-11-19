import test from "node:test";
import assert from "node:assert/strict";
import { API_VERSION, CUSTOMER_ROLES, PLATFORM_ROLES, PERMISSION_CODES } from "../packages/shared/dist/index.js";

test("shared API contract version is explicit", () => {
  assert.equal(API_VERSION, "v1");
});
test("customer and platform roles remain separate", () => {
  assert.deepEqual(CUSTOMER_ROLES, ["SUPER_ADMIN", "ADMIN", "TEAM_LEADER", "MEMBER"]);
  assert.deepEqual(PLATFORM_ROLES, ["PLATFORM_SUPER_ADMIN", "SUPPORT_AGENT", "OPERATIONS_AGENT"]);
  assert.equal(CUSTOMER_ROLES.includes("SUPPORT_AGENT"), false);
});
test("permission verbs match the approved vocabulary", () => {
  assert.deepEqual(PERMISSION_CODES, ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT", "ASSIGN", "APPROVE", "ADMINISTER"]);
});
