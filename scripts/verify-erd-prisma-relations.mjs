#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function parseRelationshipRegister(markdown) {
  return markdown.split(/\r?\n/)
    .filter((line) => line.startsWith("| ") && !line.includes("Parent / source"))
    .map((line, index) => {
      const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
      if (cells.length < 4) throw new Error(`Malformed relationship row ${index + 1}`);
      return {
        row: index + 1,
        parent: cells[0],
        child: cells[1],
        cardinality: cells[2],
        rule: cells[3],
      };
    });
}

export function parsePrismaRelations(schema) {
  const models = new Map();
  const relationPairs = new Set();

  for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const [, modelName, body] = match;
    models.set(modelName, body);
    for (const line of body.split(/\r?\n/)) {
      const field = line.trim();
      if (!field || field.startsWith("//") || field.startsWith("@@")) continue;
      const relation = field.match(/^\w+\s+(\w+)(?:\?|\[\])?\s+@relation\b/);
      if (relation) relationPairs.add(`${relation[1]}|${modelName}`);
    }
  }

  return { models, relationPairs };
}

export function reconcileRelationships(registerMarkdown, prismaSchema) {
  const rows = parseRelationshipRegister(registerMarkdown);
  const { models, relationPairs } = parsePrismaRelations(prismaSchema);
  const results = rows.map((row) => ({
    ...row,
    parentModelExists: models.has(row.parent),
    childModelExists: models.has(row.child),
    prismaRelationExists: relationPairs.has(`${row.parent}|${row.child}`),
  }));
  const duplicatePairs = rows
    .map((row) => `${row.parent}|${row.child}`)
    .filter((pair, index, all) => all.indexOf(pair) !== index);

  return {
    registerPairCount: rows.length,
    prismaModelCount: models.size,
    prismaRelationPairCount: relationPairs.size,
    duplicatePairs: [...new Set(duplicatePairs)],
    missingModels: results.filter((row) => !row.parentModelExists || !row.childModelExists),
    missingRelations: results.filter((row) => row.parentModelExists && row.childModelExists && !row.prismaRelationExists),
    results,
  };
}

async function main() {
  const register = await readFile(resolve(ROOT, "docs/database/erd/RELATIONSHIP_REGISTER.md"), "utf8");
  const schema = await readFile(resolve(ROOT, "prisma/schema.prisma"), "utf8");
  const report = reconcileRelationships(register, schema);
  console.log(`ERD relationship pairs: ${report.registerPairCount}`);
  console.log(`Prisma models: ${report.prismaModelCount}`);
  console.log(`Prisma declared parent-child relation pairs: ${report.prismaRelationPairCount}`);
  console.log(`Missing models: ${report.missingModels.length}`);
  console.log(`Missing Prisma relation pairs: ${report.missingRelations.length}`);
  console.log(`Duplicate ERD pairs: ${report.duplicatePairs.length}`);
  if (report.missingModels.length || report.missingRelations.length || report.duplicatePairs.length) {
    for (const row of report.missingModels) console.error(`Missing model: ${row.parent} -> ${row.child}`);
    for (const row of report.missingRelations) console.error(`Missing relation: ${row.parent} -> ${row.child}`);
    for (const pair of report.duplicatePairs) console.error(`Duplicate pair: ${pair}`);
    process.exitCode = 1;
  } else {
    console.log("PASS: every registered ERD pair has both Prisma models and a declared relation.");
    console.log("LIMIT: declaration presence does not prove tenant ownership consistency, database enforcement, or runtime authorization.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
