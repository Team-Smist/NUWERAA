import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const violations = [];

function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function listFiles(dir, predicate = () => true) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

// 1. Single canonical schema check (81 models, 29 enums, zero Cascade/SetNull)
const prismaFiles = listFiles(path.join(repoRoot, "prisma"), (f) => f.endsWith(".prisma"));
if (prismaFiles.length !== 1 || path.basename(prismaFiles[0]) !== "schema.prisma") {
  violations.push(`Expected exactly 1 prisma/schema.prisma file; found ${prismaFiles.length}`);
} else {
  const schemaText = fs.readFileSync(prismaFiles[0], "utf8");
  const modelCount = (schemaText.match(/^model\s+[A-Za-z0-9_]+\s+\{/gm) ?? []).length;
  const enumCount = (schemaText.match(/^enum\s+[A-Za-z0-9_]+\s+\{/gm) ?? []).length;
  if (modelCount !== 81) {
    violations.push(`Canonical v1.5 ERD model count drift (D-053): expected 81 models, found ${modelCount}`);
  }
  if (enumCount !== 29) {
    violations.push(`Canonical v1.5 ERD enum count drift (D-053): expected 29 enums, found ${enumCount}`);
  }
  if (/onDelete\s*:\s*(Cascade|SetNull)/i.test(schemaText)) {
    violations.push("Prohibited onDelete: Cascade or SetNull detected in prisma/schema.prisma (D-053)");
  }
}

// 2. Merged migration immutability & single unmerged migration lease check (D-054)
let baseMigrations = [];
try {
  const out = execFileSync("git", ["ls-tree", "-r", "--name-only", "origin/main", "prisma/migrations"], {
    cwd: repoRoot,
    encoding: "utf8",
  }).trim();
  baseMigrations = out ? out.split(/\r?\n/).filter((p) => p.endsWith("migration.sql")) : [];
} catch {
  baseMigrations = [];
}

for (const relPath of baseMigrations) {
  const localFull = path.join(repoRoot, relPath);
  if (!fs.existsSync(localFull)) {
    violations.push(`Merged migration deleted: ${relPath}`);
    continue;
  }
  const baseBlob = execFileSync("git", ["show", `origin/main:${relPath}`], { cwd: repoRoot });
  const localBlob = fs.readFileSync(localFull);
  if (sha256(baseBlob) !== sha256(localBlob)) {
    violations.push(`Merged migration modified (SHA-256 mismatch, D-054): ${relPath}`);
  }
}

const migrationsDir = path.join(repoRoot, "prisma", "migrations");
const migrationFolders = fs.existsSync(migrationsDir)
  ? fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
  : [];

const baseFolderSet = new Set(baseMigrations.map((p) => p.split("/")[2]));
const unmergedFolders = migrationFolders.filter((f) => !baseFolderSet.has(f));
if (unmergedFolders.length > 1) {
  violations.push(
    `Multiple unmerged migration folders detected (${unmergedFolders.join(", ")}); D-054 allows at most 1 unmerged forward migration per M01 lease.`,
  );
}

// 3. Destructive DDL & prohibited SQL constructs scan across migrations and invariants
const sqlFiles = [
  ...listFiles(migrationsDir, (f) => f.endsWith(".sql")),
  ...listFiles(path.join(repoRoot, "prisma", "invariants"), (f) => f.endsWith(".sql")),
];

const forbiddenSqlRules = [
  { rx: /\bDROP\s+(TABLE|COLUMN|TYPE|SCHEMA|DATABASE)\b/i, label: "DROP TABLE/COLUMN/TYPE/SCHEMA/DATABASE" },
  { rx: /\bALTER\s+TABLE\b[\s\S]{0,120}?\bDROP\s+CONSTRAINT\b/i, label: "ALTER TABLE ... DROP CONSTRAINT" },
  { rx: /\bTRUNCATE\s+TABLE\b/i, label: "TRUNCATE TABLE" },
  { rx: /\bDISABLE\s+TRIGGER\b/i, label: "DISABLE TRIGGER" },
  { rx: /\bSET\s+(LOCAL\s+)?session_replication_role\b/i, label: "SET session_replication_role" },
  { rx: /\b(ENABLE|FORCE)\s+ROW\s+LEVEL\s+SECURITY\b/i, label: "ROW LEVEL SECURITY (prohibited per v1.6.1)" },
  { rx: /\bON\s+DELETE\s+(CASCADE|SET\s+NULL)\b/i, label: "ON DELETE CASCADE / SET NULL" },
  { rx: /\bCOPY\b[^\r\n;]+\bFROM\s+PROGRAM\b/i, label: "COPY ... FROM PROGRAM" },
  { rx: /\bSECURITY\s+DEFINER\b/i, label: "SECURITY DEFINER privilege escalation" },
];

for (const sqlFile of sqlFiles) {
  // Strip single-line SQL comments before scanning so doc comments don't false-positive
  const rawSql = fs.readFileSync(sqlFile, "utf8");
  const stripped = rawSql.replace(/--[^\r\n]*/g, "");
  for (const rule of forbiddenSqlRules) {
    if (rule.rx.test(stripped)) {
      violations.push(`Prohibited SQL construct (${rule.label}) in ${path.relative(repoRoot, sqlFile)}`);
    }
  }
}

// 4. Block $queryRawUnsafe / $executeRawUnsafe across apps/ and packages/
for (const dir of ["apps", "packages"]) {
  const tsFiles = listFiles(path.join(repoRoot, dir), (f) => /\.(ts|tsx|js|mjs)$/.test(f) && !f.includes("node_modules") && !f.includes("dist"));
  for (const f of tsFiles) {
    const content = fs.readFileSync(f, "utf8");
    if (/\$queryRawUnsafe\s*\(|\$executeRawUnsafe\s*\(/.test(content)) {
      violations.push(`Prohibited $queryRawUnsafe/$executeRawUnsafe in ${path.relative(repoRoot, f)} (D-054)`);
    }
  }
}

if (violations.length > 0) {
  console.error("Migration & Schema Policy Verification FAILED (D-053 / D-054):");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `Migration & Schema Policy Verification PASSED (81 models, 29 enums, ${sqlFiles.length} SQL files verified).`,
);
