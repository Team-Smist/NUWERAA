import fs from "node:fs";

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, "utf8");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function deny(reason) {
  process.stdout.write(JSON.stringify({ decision: "deny", reason }) + "\n");
  process.exit(0);
}


function passThrough() {
  process.stdout.write('{"decision":"allow"}\n');
  process.exit(0);
}


const payload = readStdinJson();
const toolName = String(payload?.toolCall?.name ?? "").toLowerCase();
const args = payload?.toolCall?.args ?? {};

if (toolName === "write_file" || toolName === "edit_file") {
  const targetPath = String(args.Path ?? args.path ?? "").replace(/\\/g, "/");
  const immutableArchivePatterns = [
    /\/docs\/source-of-truth\//i,
    /NUWERAA_Blueprint_Pack_v1\.4\.zip$/i,
    /\/docs\/handovers\/NUWERAA_v1\.7_Master_Engineering_Handover\//i,
  ];
  for (const rx of immutableArchivePatterns) {
    if (rx.test(targetPath)) {
      deny(`Ring-0 policy (D-056): immutable source archive path '${targetPath}' cannot be modified.`);
    }
  }
  passThrough();
}

if (toolName === "run_command") {
  const rawCmd = String(args.CommandLine ?? args.commandLine ?? "");
  let decodedCmd = rawCmd;
  try {
    decodedCmd = decodeURIComponent(rawCmd);
  } catch {
    decodedCmd = rawCmd;
  }
  const combined = `${rawCmd}\n${decodedCmd}`;

  const commandBlocks = [
    {
      rx: /\bgh\s+pr\s+merge\b[^\r\n]*(--admin|--bypass)/i,
      reason: "Ring-0 policy (D-056): 'gh pr merge --admin/--bypass' is strictly prohibited.",
    },
    {
      rx: /\bgit\s+push\b[^\r\n]*(--force\b|-f\b|--force-with-lease\b)/i,
      reason: "Git safety policy: force-pushing is prohibited.",
    },
    {
      rx: /\bgit\s+push\s+(origin\s+)?(HEAD:)?main(\s|$)/i,
      reason: "Git safety policy (D-056): direct pushes to 'main' are prohibited; use feature branches and reviewed PRs.",
    },
    {
      rx: /\bgit\s+reset\s+--hard\b/i,
      reason: "Git safety policy: 'git reset --hard' is prohibited.",
    },
    {
      rx: /\bgit\s+clean\b[^\r\n]*-[a-z]*f/i,
      reason: "Git safety policy: 'git clean -f' is prohibited to protect untracked artifacts.",
    },
    {
      rx: /\bnpm\s+run\s+db:migrate:dev\b|\bprisma\s+(migrate\s+(dev|reset|resolve)|db\s+(push|execute))\b/i,
      reason: "Database policy (D-054): destructive or ambient-.env Prisma CLI commands are prohibited. Use 'node scripts/run-disposable-db-tests.mjs'.",
    },
    {
      rx: /\b(drop\s+database|dropdb|createdb|template)\s+["']?nuweraa["']?(\s|;|$)/i,
      reason: "Database policy (D-054): touching preserved 'nuweraa' database is strictly prohibited.",
    },
    {
      rx: /(PGDATABASE\s*=\s*["']?nuweraa["']?(?![_-]test|[_-]migration_test))|(\\c\s+nuweraa(?![_-]test|[_-]migration_test))|(:\/\/[^\s"']+\/nuweraa(?=[?\s"']|$))/i,
      reason: "Database policy (D-054): connections targeting preserved 'nuweraa' database are blocked; target 'nuweraa_migration_test' only.",
    },
    {
      rx: /manual-invariants\.candidate\.sql/i,
      reason: "Database policy: wholesale execution of 'prisma/manual-invariants.candidate.sql' is prohibited.",
    },
  ];

  if (!/\bgit\s+(status|diff|log|show)\b/i.test(rawCmd)) {
    for (const rule of commandBlocks) {
      if (rule.rx.test(combined)) {
        deny(rule.reason);
      }
    }
  }
}

passThrough();
