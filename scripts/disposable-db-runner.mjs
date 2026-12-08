import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import pg from "pg";

const repoRoot = process.cwd();

const DEFAULT_DISPOSABLE_URL = "postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test";
const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost"]);
const ALLOWED_DB_NAME_RX = /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;
const SAFE_SQL_IDENT_RX = /^[a-z0-9_]+$/i;

const WIN_PG_BIN = "C:\\Program Files\\PostgreSQL\\18\\bin";
const WIN_PG_CTL = path.join(WIN_PG_BIN, "pg_ctl.exe");
const WIN_INITDB = path.join(WIN_PG_BIN, "initdb.exe");
const DEFAULT_WIN_PGDATA =
  process.env.NUWERAA_EPHEMERAL_PGDATA ||
  "C:\\Users\\ASUS\\.gemini\\antigravity\\brain\\f07c354a-d533-45b7-95bd-604959132071\\scratch\\pg18_disposable_data";

function redactUrl(raw) {
  return String(raw).replace(/:\/\/.*@/g, "://***:***@");
}

function parseAndValidateTargetUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid disposable PostgreSQL URL syntax.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(`Unsupported protocol "${parsed.protocol}"; expected postgres:// or postgresql://.`);
  }

  const host = decodeURIComponent(parsed.hostname).toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    throw new Error(
      `Refusing non-local database host "${host}". Disposable tests may only target 127.0.0.1 or localhost.`,
    );
  }

  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!dbName) {
    throw new Error("Disposable PostgreSQL URL must include an explicit database name.");
  }

  if (dbName.toLowerCase() === "nuweraa") {
    throw new Error('CRITICAL SAFETY BLOCK: Refusing to touch preserved database "nuweraa".');
  }

  if (!ALLOWED_DB_NAME_RX.test(dbName) || !SAFE_SQL_IDENT_RX.test(dbName)) {
    throw new Error(
      `Refusing database "${dbName}": does not match disposable allowlist /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i.`,
    );
  }

  const port = parsed.port ? Number(parsed.port) : 5432;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port "${parsed.port}".`);
  }

  const adminUrlObj = new URL(parsed.toString());
  adminUrlObj.pathname = "/postgres";

  return {
    targetUrl: parsed.toString(),
    adminUrl: adminUrlObj.toString(),
    host,
    port,
    dbName,
  };
}

function isTcpPortReachable(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function maybeStartEphemeralWindowsPg(host, port) {
  if (process.platform !== "win32" || port !== 54330 || !fs.existsSync(WIN_PG_CTL)) {
    return null;
  }

  let dataDir = DEFAULT_WIN_PGDATA;
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    if (!fs.existsSync(WIN_INITDB)) {
      return null;
    }
    dataDir = path.join(os.tmpdir(), "nuweraa_pg18_disposable_54330");
    if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
      fs.mkdirSync(dataDir, { recursive: true });
      console.log(`[disposable-db] Initializing ephemeral PostgreSQL 18 cluster in ${dataDir}...`);
      execFileSync(
        WIN_INITDB,
        ["-D", dataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--no-locale"],
        { stdio: "inherit" },
      );
    }
  }

  const logPath = path.join(dataDir, "pg_disposable_54330.log");
  console.log(`[disposable-db] Starting ephemeral PostgreSQL 18 on ${host}:${port}...`);
  execFileSync(
    WIN_PG_CTL,
    ["-D", dataDir, "-l", logPath, "-o", `-p ${port} -h ${host}`, "-w", "start"],
    { stdio: "inherit" },
  );
  return { dataDir };
}

function stopEphemeralWindowsPg(handle) {
  if (!handle || !handle.dataDir || !fs.existsSync(WIN_PG_CTL)) return;
  try {
    console.log("[disposable-db] Stopping ephemeral PostgreSQL 18 cluster...");
    execFileSync(WIN_PG_CTL, ["-D", handle.dataDir, "-m", "fast", "stop"], {
      stdio: "inherit",
    });
  } catch (err) {
    console.warn(`[disposable-db] Warning stopping ephemeral cluster: ${err?.message ?? err}`);
  }
}

function buildScrubbedChildEnv(targetUrl) {
  const env = { ...process.env };
  delete env.PGDATABASE;
  delete env.PGHOST;
  delete env.PGPORT;
  delete env.PGUSER;
  delete env.PGPASSWORD;
  env.DATABASE_URL = targetUrl;
  env.NUWERAA_TEST_DATABASE_URL = targetUrl;
  return env;
}

function runChildChecked(label, command, args, env, useShell = false) {
  console.log(`\n[disposable-db] >>> ${label}`);
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    env,
    stdio: "inherit",
    shell: useShell,
  });
  if (result.error) {
    throw new Error(`${label} failed to launch: ${redactUrl(result.error.message)}`);
  }
  if (result.status !== 0) {
    throw new Error(`${label} exited with non-zero status ${result.status}`);
  }
}

async function main() {
  // Never load ambient .env DATABASE_URL (which points to preserved `nuweraa`).
  delete process.env.PGDATABASE;
  const rawUrl = process.env.NUWERAA_TEST_DATABASE_URL || DEFAULT_DISPOSABLE_URL;
  const { targetUrl, adminUrl, host, port, dbName } = parseAndValidateTargetUrl(rawUrl);

  console.log(
    `[disposable-db] Validated disposable target: host=${host} port=${port} database=${dbName}`,
  );

  let ephemeralHandle = null;
  const alreadyRunning = await isTcpPortReachable(host, port);
  if (!alreadyRunning) {
    ephemeralHandle = maybeStartEphemeralWindowsPg(host, port);
    const reachableAfterStart = await isTcpPortReachable(host, port, 3000);
    if (!reachableAfterStart) {
      throw new Error(
        `Disposable PostgreSQL instance is not reachable at ${host}:${port}. Start an isolated disposable cluster or set NUWERAA_TEST_DATABASE_URL.`,
      );
    }
  } else {
    console.log(`[disposable-db] Attached to running PostgreSQL listener at ${host}:${port}`);
  }

  try {
    // 1. Connect to maintenance DB (`postgres`), log server identity, drop & recreate disposable DB
    const adminClient = new pg.Client({ connectionString: adminUrl });
    await adminClient.connect();
    try {
      const { rows: metaRows } = await adminClient.query(
        `SELECT version() AS pg_version,
                current_database() AS maintenance_db,
                current_user AS connected_role,
                inet_server_port() AS server_port`,
      );
      const meta = metaRows[0];
      console.log(
        `[disposable-db] Server identity: port=${meta.server_port} role=${meta.connected_role} maintenance_db=${meta.maintenance_db} version="${meta.pg_version}"`,
      );

      if (dbName.toLowerCase() === "nuweraa" || !ALLOWED_DB_NAME_RX.test(dbName)) {
        throw new Error(`Safety assertion failed before DROP/CREATE for "${dbName}".`);
      }

      await adminClient.query(
        `SELECT pg_terminate_backend(pid)
           FROM pg_stat_activity
          WHERE datname = $1
            AND pid <> pg_backend_pid()`,
        [dbName],
      );
      await adminClient.query(`DROP DATABASE IF EXISTS "${dbName}"`);
      await adminClient.query(`CREATE DATABASE "${dbName}"`);
      console.log(`[disposable-db] Fresh disposable database "${dbName}" created.`);
    } finally {
      await adminClient.end();
    }

    // 2. Connect directly to disposable DB and hard-assert current_database()
    const verifyClient = new pg.Client({ connectionString: targetUrl });
    await verifyClient.connect();
    try {
      const { rows } = await verifyClient.query(
        "SELECT current_database() AS db_name, inet_server_port() AS server_port",
      );
      if (rows[0].db_name !== dbName || rows[0].db_name.toLowerCase() === "nuweraa") {
        throw new Error(
          `Runtime database identity mismatch: expected "${dbName}", observed "${rows[0].db_name}".`,
        );
      }
      console.log(
        `[disposable-db] Verified active connection current_database()="${rows[0].db_name}" on port ${rows[0].server_port}.`,
      );
    } finally {
      await verifyClient.end();
    }

    const childEnv = buildScrubbedChildEnv(targetUrl);
    const prismaCliPath = path.join(repoRoot, "node_modules", "prisma", "build", "index.js");

    // 3. Replay full ordered canonical migration stream via prisma migrate deploy
    runChildChecked(
      "Replay ordered Prisma migrations (prisma migrate deploy --config prisma7.config.ts)",
      process.execPath,
      [prismaCliPath, "migrate", "deploy", "--config", "prisma7.config.ts"],
      childEnv,
      false,
    );

    // 4. Verify zero schema drift between deployed disposable DB and canonical prisma/schema.prisma
    runChildChecked(
      "Verify zero Prisma schema drift (prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code)",
      process.execPath,
      [
        prismaCliPath,
        "migrate",
        "diff",
        "--from-config-datasource",
        "--to-schema",
        "prisma/schema.prisma",
        "--exit-code",
        "--config",
        "prisma7.config.ts",
      ],
      childEnv,
      false,
    );

    // 5. Inspect _prisma_migrations & physical object counts on disposable DB
    const inspectClient = new pg.Client({ connectionString: targetUrl });
    await inspectClient.connect();
    try {
      const migs = await inspectClient.query(
        `SELECT migration_name, finished_at IS NOT NULL AS completed, applied_steps_count
           FROM public."_prisma_migrations"
          ORDER BY migration_name ASC`,
      );
      console.log("[disposable-db] Applied _prisma_migrations:", JSON.stringify(migs.rows));

      const counts = await inspectClient.query(
        `SELECT
           (SELECT COUNT(*)::int FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations') AS table_count,
           (SELECT COUNT(*)::int FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e') AS enum_count,
           (SELECT COUNT(*)::int FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = 'public' AND c.contype = 'c') AS check_count,
           (SELECT COUNT(*)::int FROM pg_trigger tr JOIN pg_class cl ON cl.oid = tr.tgrelid JOIN pg_namespace n ON n.oid = cl.relnamespace WHERE n.nspname = 'public' AND NOT tr.tgisinternal) AS trigger_count`,
      );
      console.log("[disposable-db] Deployed catalog counts:", JSON.stringify(counts.rows[0]));
    } finally {
      await inspectClient.end();
    }

    // 6. Execute full tests/database/*.test.mjs suite via Node built-in test runner
    const testsDir = path.join(repoRoot, "tests", "database");
    const testFiles = fs
      .readdirSync(testsDir)
      .filter((f) => f.endsWith(".test.mjs"))
      .sort()
      .map((f) => path.join("tests", "database", f));

    if (testFiles.length === 0) {
      throw new Error("No database test files found in tests/database/*.test.mjs.");
    }

    runChildChecked(
      `Execute disposable PostgreSQL test suite (${testFiles.length} files)`,
      process.execPath,
      ["--test", ...testFiles],
      childEnv,
      false,
    );

    console.log(
      `\n[disposable-db] SUCCESS: Migration replay, zero-drift check, and all ${testFiles.length} database test suites PASSED on disposable "${dbName}".`,
    );
  } finally {
    stopEphemeralWindowsPg(ephemeralHandle);
  }
}

main().catch((err) => {
  console.error(`[disposable-db] FAILED: ${redactUrl(err?.message ?? String(err))}`);
  process.exit(1);
});
