import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const repoRoot = process.cwd();
const verifierScript = path.resolve(repoRoot, "scripts/verify-pr-policy.mjs");

test("compute-tree-sha matches between working index and --tree-ref=HEAD", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nuweraa-ring0-parity-"));
  try {
    const run = (cmd, args) =>
      execFileSync(cmd, args, { cwd: tmpDir, encoding: "utf8" }).trim();
    run("git", ["init", "-b", "main"]);
    run("git", ["config", "user.name", "Test"]);
    run("git", ["config", "user.email", "test@example.com"]);
    fs.writeFileSync(path.join(tmpDir, "README.md"), "parity\n");
    run("git", ["add", "README.md"]);
    run("git", ["commit", "-m", "init"]);

    const indexSha = execFileSync(process.execPath, [verifierScript, "--compute-tree-sha"], {
      cwd: tmpDir,
      encoding: "utf8",
    }).trim();
    const headSha = execFileSync(
      process.execPath,
      [verifierScript, "--compute-tree-sha", "--tree-ref=HEAD"],
      { cwd: tmpDir, encoding: "utf8" },
    ).trim();

    assert.match(indexSha, /^[a-f0-9]{64}$/);
    assert.equal(headSha, indexSha);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PR-head attestation stays valid even when main advances and changes merge tree", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nuweraa-ring0-test-"));
  try {
    const run = (cmd, args) =>
      execFileSync(cmd, args, { cwd: tmpDir, encoding: "utf8" }).trim();

    run("git", ["init", "-b", "main"]);
    run("git", ["config", "user.name", "Test"]);
    run("git", ["config", "user.email", "test@example.com"]);

    fs.writeFileSync(path.join(tmpDir, "README.md"), "base\n");
    run("git", ["add", "README.md"]);
    run("git", ["commit", "-m", "base"]);

    // Create PR branch and commit feature change
    run("git", ["checkout", "-b", "feat/test-pr"]);
    fs.writeFileSync(path.join(tmpDir, "feature.txt"), "feature v1\n");
    run("git", ["add", "feature.txt"]);
    run("git", ["commit", "-m", "feat: add feature"]);
    const prHeadSha = run("git", ["rev-parse", "HEAD"]);

    // Compute tree SHA at PR head
    const prTreeSha = execFileSync(
      process.execPath,
      [verifierScript, "--compute-tree-sha", `--tree-ref=${prHeadSha}`],
      { cwd: tmpDir, encoding: "utf8" },
    ).trim();

    // Advance main with a simulated refresh commit
    run("git", ["checkout", "main"]);
    fs.writeFileSync(path.join(tmpDir, "STATUS.md"), "refreshed at t1\n");
    run("git", ["add", "STATUS.md"]);
    run("git", ["commit", "-m", "chore: refresh status on main"]);

    // Merge main into an ephemeral merge checkout (simulating refs/pull/N/merge)
    run("git", ["checkout", "--detach", prHeadSha]);
    run("git", ["merge", "--no-edit", "main"]);

    // Write attestation bound to prTreeSha
    fs.mkdirSync(path.join(tmpDir, "docs/project-control/attestations"), { recursive: true });
    const attPath = path.join(tmpDir, "docs/project-control/attestations/PR-999.json");
    fs.writeFileSync(
      attPath,
      JSON.stringify({
        prNumber: 999,
        attestedSourceTreeSha: prTreeSha,
        authorAgents: ["agent-07-database-prisma-architect"],
        reviewers: [
          { agentId: "agent-03-technical-integration-lead", verdict: "APPROVE" },
          { agentId: "agent-09-application-security", verdict: "APPROVE" },
          { agentId: "agent-15-qa-test-automation", verdict: "APPROVE" },
        ],
      }),
    );

    // Without --tree-ref, the merge checkout tree differs from prTreeSha and fails
    assert.throws(() =>
      execFileSync(
        process.execPath,
        [verifierScript, "--base=main", `--attestation=${attPath}`],
        { cwd: tmpDir, stdio: "pipe" },
      ),
    );

    // With --tree-ref=<prHeadSha>, verification passes cleanly despite main advancing
    const out = execFileSync(
      process.execPath,
      [
        verifierScript,
        "--base=main",
        `--tree-ref=${prHeadSha}`,
        `--attestation=${attPath}`,
      ],
      { cwd: tmpDir, encoding: "utf8" },
    );
    assert.match(out, /PR Policy Verification PASSED/);

    // Non-commit tree SHA in --tree-ref must be rejected (never silently treated as empty diff)
    const rawTreeSha = run("git", ["rev-parse", `${prHeadSha}^{tree}`]);
    assert.throws(() =>
      execFileSync(
        process.execPath,
        [
          verifierScript,
          "--base=main",
          `--tree-ref=${rawTreeSha}`,
          `--attestation=${attPath}`,
        ],
        { cwd: tmpDir, stdio: "pipe" },
      ),
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
