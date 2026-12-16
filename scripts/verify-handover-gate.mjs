import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const ledgerPath = path.join(repoRoot, "docs", "project-control", "RELEASE_GATE_EVIDENCE.json");
const violations = [];

const ALLOWED_STATUSES = new Set([
  "VERIFIED",
  "MERGED_VERIFICATION_PENDING",
  "IN_PROGRESS",
  "BLOCKED",
  "OPEN",
  "NOT_STARTED",
]);
const ALLOWED_EVIDENCE_TYPES = new Set(["pull_request", "workflow_run", "issue"]);

if (!fs.existsSync(ledgerPath)) {
  console.error("Missing docs/project-control/RELEASE_GATE_EVIDENCE.json");
  process.exit(1);
}

const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
if (ledger.schema_version !== 1) {
  violations.push(`schema_version must remain 1 for generate-project-status.mjs; found ${ledger.schema_version}`);
}

if (!Array.isArray(ledger.gates) || ledger.gates.length !== 5) {
  violations.push("RELEASE_GATE_EVIDENCE.json must declare all 5 canonical release gates");
} else {
  for (const gate of ledger.gates) {
    if (!ALLOWED_STATUSES.has(gate.status)) {
      violations.push(`Gate '${gate.id}' has unsupported status '${gate.status}'`);
    }
    const evidence = Array.isArray(gate.evidence) ? gate.evidence : [];
    for (const item of evidence) {
      if (!ALLOWED_EVIDENCE_TYPES.has(item.type)) {
        violations.push(`Gate '${gate.id}' uses unsupported evidence.type '${item.type}'`);
      }
    }
    if (gate.status === "VERIFIED") {
      if (gate.id === "release-assurance" && !String(gate.reviewed_by ?? "").includes("Project Owner")) {
        violations.push("Phase 5 (release-assurance) VERIFIED status requires explicit Project Owner / Sponsor sign-off (D-056)");
      }
      const hasPr = evidence.some((e) => e.type === "pull_request" && Number.isInteger(e.number));
      const hasRun = evidence.some((e) => e.type === "workflow_run" && Number.isInteger(e.id));
      if (!hasPr || !hasRun) {
        violations.push(
          `Gate '${gate.id}' marked VERIFIED without both a merged pull_request number and completed CI workflow_run id (two-step rule D-056)`,
        );
      }
    }
  }
}

if (violations.length > 0) {
  console.error("Release-Gate Ledger Verification FAILED (D-056):");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log("Release-Gate Ledger Verification PASSED (RELEASE_GATE_EVIDENCE.json compatible with generate-project-status.mjs).");
