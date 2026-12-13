import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const repoRoot = process.cwd();

function git(gitArgs) {
  return execFileSync("git", gitArgs, { cwd: repoRoot, encoding: "utf8" }).trim();
}

const treeRef = args.find((a) => a.startsWith("--tree-ref="))?.split("=")[1];

export function computeAttestedSourceTreeSha(ref = treeRef) {
  const entries = ref
    ? git(["ls-tree", "-r", "--full-tree", ref])
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [meta, filePath] = line.split("\t");
          const parts = meta.trim().split(/\s+/);
          const blobSha = parts[2];
          return { filePath: filePath.replace(/\\/g, "/"), blobSha };
        })
    : git(["ls-files", "--stage"])
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [meta, filePath] = line.split("\t");
          const [, blobSha] = meta.trim().split(/\s+/);
          return { filePath: filePath.replace(/\\/g, "/"), blobSha };
        });

  const sorted = entries
    .filter((entry) => !entry.filePath.startsWith("docs/project-control/attestations/"))
    .sort((a, b) => a.filePath.localeCompare(b.filePath));

  const hash = crypto.createHash("sha256");
  for (const entry of sorted) {
    hash.update(`${entry.filePath}:${entry.blobSha}\n`);
  }
  return hash.digest("hex");
}

if (args.includes("--compute-tree-sha")) {
  process.stdout.write(computeAttestedSourceTreeSha() + "\n");
  process.exit(0);
}

const baseRef = args.find((a) => a.startsWith("--base="))?.split("=")[1] ?? "origin/main";
const allowRing0Bootstrap = args.includes("--bootstrap") || process.env.NUWERAA_RING0_BOOTSTRAP === "true";
const attestationArg = args.find((a) => a.startsWith("--attestation="))?.split("=")[1];

const RING0_IMMUTABLE_ARCHIVES = [
  /^docs\/source-of-truth\//,
  /^NUWERAA_Blueprint_Pack_v1\.4\.zip$/,
  /^docs\/handovers\/NUWERAA_v1\.7_Master_Engineering_Handover\//,
];

const RING0_CONTROL_PLANE = [
  /^\.agents\//,
  /^AGENTS\.md$/,
  /^\.github\/workflows\//,
  /^scripts\/verify-[a-z0-9-]+\.mjs$/,
  /^scripts\/run-disposable-db-tests\.mjs$/,
  /^scripts\/generate-project-status\.mjs$/,
];

const violations = [];

if (treeRef) {
  let objType = "";
  try {
    objType = git(["cat-file", "-t", treeRef]);
  } catch {
    objType = "";
  }
  if (objType !== "commit") {
    violations.push(`--tree-ref must resolve to a commit object (got '${objType || "invalid"}')`);
  }
}

let changedFiles = [];
if (violations.length === 0) {
  try {
    const diffOut = git(["diff", "--name-only", `${baseRef}...${treeRef || "HEAD"}`]);
    changedFiles = diffOut ? diffOut.split(/\r?\n/).filter(Boolean).map((p) => p.replace(/\\/g, "/")) : [];
  } catch (err) {
    violations.push(
      `Failed to compute diff against ${baseRef}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

for (const file of changedFiles) {
  if (RING0_IMMUTABLE_ARCHIVES.some((rx) => rx.test(file))) {
    violations.push(`Immutable archive modified: ${file}`);
  }
  if (!allowRing0Bootstrap && RING0_CONTROL_PLANE.some((rx) => rx.test(file))) {
    violations.push(`Ring-0 control-plane file modified without Sponsor bootstrap authorization: ${file}`);
  }
}

if (attestationArg) {
  const attestationPath = path.resolve(repoRoot, attestationArg);
  if (!fs.existsSync(attestationPath)) {
    violations.push(`Missing attestation file: ${attestationArg}`);
  } else {
    const att = JSON.parse(fs.readFileSync(attestationPath, "utf8"));
    const actualTreeSha = computeAttestedSourceTreeSha();
    if (att.attestedSourceTreeSha !== actualTreeSha) {
      violations.push(
        `Attestation tree SHA mismatch: expected ${actualTreeSha}, found ${att.attestedSourceTreeSha}`,
      );
    }
    const authors = new Set(Array.isArray(att.authorAgents) ? att.authorAgents : []);
    const reviewers = Array.isArray(att.reviewers) ? att.reviewers : [];
    if (reviewers.length < 3) {
      violations.push(`At least 3 independent reviewer attestations required; found ${reviewers.length}`);
    }
    for (const r of reviewers) {
      if (authors.has(r.agentId)) {
        violations.push(`Separation-of-duties violation: ${r.agentId} is both author and reviewer`);
      }
      if (r.verdict !== "APPROVE") {
        violations.push(`Reviewer ${r.agentId} verdict is '${r.verdict}' (must be APPROVE)`);
      }
    }
    const reviewerIds = new Set(reviewers.map((r) => r.agentId));
    for (const req of ["agent-03-technical-integration-lead", "agent-09-application-security", "agent-15-qa-test-automation"]) {
      if (!reviewerIds.has(req)) {
        violations.push(`Missing mandatory reviewer attestation from ${req}`);
      }
    }
    if (changedFiles.some((f) => f.startsWith("prisma/") || f.startsWith("tests/database/"))) {
      if (!reviewerIds.has("agent-07-database-prisma-architect") && !authors.has("agent-07-database-prisma-architect")) {
        violations.push("Database path touched without Member 01 (agent-07-database-prisma-architect) ownership/review");
      }
      if (!reviewerIds.has("agent-02-solution-architect")) {
        violations.push("Database/schema change requires agent-02-solution-architect ERD conformance attestation (D-053)");
      }
    }
  }
}

if (violations.length > 0) {
  console.error("PR Policy Verification FAILED (D-056):");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`PR Policy Verification PASSED (${changedFiles.length} changed files checked against ${baseRef}).`);
