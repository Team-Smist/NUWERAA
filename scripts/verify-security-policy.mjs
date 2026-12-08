import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const violations = [];

function listFiles(dir, predicate = () => true) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === "generated") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

// 1. Scan apps/ and packages/ for eval, new Function, dangerouslySetInnerHTML, and leaked secrets
const sourceFiles = [
  ...listFiles(path.join(repoRoot, "apps"), (f) => /\.(ts|tsx|js|mjs)$/.test(f)),
  ...listFiles(path.join(repoRoot, "packages"), (f) => /\.(ts|tsx|js|mjs)$/.test(f)),
];

for (const file of sourceFiles) {
  const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
  const isSpec = /\.(spec|test)\.(ts|tsx|js|mjs)$/.test(rel);
  const text = fs.readFileSync(file, "utf8");
  const codeOnly = text.replace(/\/\/[^\r\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

  if (!isSpec) {
    if (/\beval\s*\(/.test(codeOnly) || /\bnew\s+Function\s*\(/.test(codeOnly)) {
      violations.push(`Prohibited dynamic execution (eval / new Function, D-049/D-055) in ${rel}`);
    }
    if (/dangerouslySetInnerHTML/.test(codeOnly)) {
      violations.push(`Prohibited dangerouslySetInnerHTML in ${rel}`);
    }
  }
  if (/sk-(proj|live)-[A-Za-z0-9_-]{20,}/.test(text)) {
    violations.push(`Potential hardcoded API secret detected in ${rel}`);
  }
}

// 2. Enforce pinned @Public() controller allowlist when @Public() is used (D-055)
const ALLOWED_PUBLIC_CONTROLLERS = new Set([
  "apps/api/src/health/health.controller.ts",
  "apps/api/src/auth/customer-auth.controller.ts",
  "apps/api/src/auth/platform-auth.controller.ts",
  "apps/api/src/billing/payhere-webhook.controller.ts",
]);

const controllerFiles = listFiles(path.join(repoRoot, "apps", "api", "src"), (f) =>
  f.endsWith(".controller.ts"),
);

const authModulePath = path.join(repoRoot, "apps", "api", "src", "auth", "auth.module.ts");
const authImplemented = fs.existsSync(authModulePath);

if (authImplemented) {
  const appModuleText = fs.readFileSync(path.join(repoRoot, "apps", "api", "src", "app.module.ts"), "utf8");
  if (!/APP_GUARD/.test(appModuleText) && !/AuthModule/.test(appModuleText)) {
    violations.push("AuthModule exists but is not wired into AppModule with global APP_GUARD (D-055)");
  }
}

for (const ctrl of controllerFiles) {
  const rel = path.relative(repoRoot, ctrl).replace(/\\/g, "/");
  const text = fs.readFileSync(ctrl, "utf8");
  if (/@Public\s*\(/.test(text) && !ALLOWED_PUBLIC_CONTROLLERS.has(rel)) {
    violations.push(`Unapproved @Public() route outside Ring-0 allowlist in ${rel} (D-055)`);
  }
  if (authImplemented && !ALLOWED_PUBLIC_CONTROLLERS.has(rel)) {
    const hasExplicitAuthDecorator =
      /@RequireCustomerPermission\s*\(|@RequirePlatformPermission\s*\(|@CustomerAuthenticated\s*\(|@PlatformAuthenticated\s*\(/.test(
        text,
      );
    if (!hasExplicitAuthDecorator) {
      violations.push(
        `Controller ${rel} lacks explicit @RequireCustomerPermission / @RequirePlatformPermission decorator (default-deny D-055)`,
      );
    }
  }
}

// 3. No .skip or .only in security or database acceptance test suites
const criticalTests = [
  ...listFiles(path.join(repoRoot, "tests", "security"), (f) => /\.(spec|test)\.(ts|js|mjs)$/.test(f)),
  ...listFiles(path.join(repoRoot, "apps", "api", "src", "auth"), (f) => /\.(spec|test)\.ts$/.test(f)),
];

for (const testFile of criticalTests) {
  const rel = path.relative(repoRoot, testFile).replace(/\\/g, "/");
  const text = fs.readFileSync(testFile, "utf8");
  if (/\b(it|test|describe)\.(only|skip)\s*\(/.test(text)) {
    violations.push(`Prohibited .only or .skip in security test suite ${rel} (D-055)`);
  }
}

if (violations.length > 0) {
  console.error("Security Policy Verification FAILED (D-055):");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `Security Policy Verification PASSED (${sourceFiles.length} source files, ${controllerFiles.length} controllers checked).`,
);
