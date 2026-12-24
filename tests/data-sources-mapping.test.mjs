import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const shared = require("../packages/shared/dist/index.js");

test("D-051 retail golden CSV fixture parses cleanly and passes validateFieldMappings", () => {
  const csvPath = path.resolve(process.cwd(), "tests/fixtures/data-sources/retail-d051-pos-sales.csv");
  const csvContent = fs.readFileSync(csvPath, "utf8");
  const parsed = shared.parseUploadContent(csvContent);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.headers, [
    "recorded_date",
    "team_code",
    "gross_sales_lkr",
    "cogs_lkr",
    "transaction_count",
  ]);
  assert.equal(parsed.rows.length, 3);

  const validation = shared.validateFieldMappings(
    [
      { fieldName: "gross_sales_lkr", physicalDataType: "NUMBER", nullable: false },
      { fieldName: "cogs_lkr", physicalDataType: "NUMBER", nullable: false },
      { fieldName: "transaction_count", physicalDataType: "NUMBER", nullable: false },
    ],
    [
      { code: "GROSS_SALES_LKR", name: "Gross Sales (LKR)", dataType: "DECIMAL" },
      { code: "COGS_LKR", name: "COGS (LKR)", dataType: "DECIMAL" },
      { code: "TRANSACTION_COUNT", name: "Transaction Count", dataType: "INTEGER" },
    ],
    [
      { physicalFieldName: "gross_sales_lkr", semanticVariableCode: "GROSS_SALES_LKR" },
      { physicalFieldName: "cogs_lkr", semanticVariableCode: "COGS_LKR" },
      { physicalFieldName: "transaction_count", semanticVariableCode: "TRANSACTION_COUNT" },
    ],
    ["GROSS_SALES_LKR", "COGS_LKR", "TRANSACTION_COUNT"],
  );
  assert.equal(validation.valid, true);
});
