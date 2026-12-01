import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { reconcileRelationships } from "../scripts/verify-erd-prisma-relations.mjs";

test("all canonical ERD relationship pairs are declared in the current Prisma schema", async () => {
  const root = process.cwd();
  const [register, schema] = await Promise.all([
    readFile(resolve(root, "docs/database/erd/RELATIONSHIP_REGISTER.md"), "utf8"),
    readFile(resolve(root, "prisma/schema.prisma"), "utf8"),
  ]);
  const report = reconcileRelationships(register, schema);

  assert.equal(report.registerPairCount, 156);
  assert.equal(report.prismaModelCount, 81);
  assert.deepEqual(report.missingModels, []);
  assert.deepEqual(report.missingRelations, []);
  assert.deepEqual(report.duplicatePairs, []);
});

test("reconciliation reports missing parent-child relations rather than silently accepting them", () => {
  const register = [
    "| Parent / source | Child / target | Cardinality | Relationship rule |",
    "|---|---|---:|---|",
    "| Tenant | Organization | 1:1 | one-to-one binding |",
  ].join("\n");
  const schema = [
    "model Tenant {",
    "  id String @id",
    "}",
    "model Organization {",
    "  id String @id",
    "}",
  ].join("\n");
  const report = reconcileRelationships(register, schema);
  assert.equal(report.missingModels.length, 0);
  assert.equal(report.missingRelations.length, 1);
  assert.equal(report.missingRelations[0].parent, "Tenant");
});
