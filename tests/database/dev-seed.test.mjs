import assert from "node:assert/strict";
import test from "node:test";
import {
  assertDevDatabaseUrl,
  seedDevDatabase,
} from "../../prisma/seeds/dev-seed.mjs";

test("assertDevDatabaseUrl allows only local nuweraa_dev and blocks protected databases", () => {
  assert.throws(() => assertDevDatabaseUrl(""));
  assert.throws(() => assertDevDatabaseUrl("postgresql://postgres@127.0.0.1:54329/nuweraa"));
  assert.throws(() => assertDevDatabaseUrl("postgresql://postgres@127.0.0.1:54329/nuweraa_mvp"));
  assert.throws(() => assertDevDatabaseUrl("postgresql://postgres@127.0.0.1:54329/nuweraa_audit_test_20261203"));
  assert.throws(() => assertDevDatabaseUrl("postgresql://postgres@127.0.0.1:54330/nuweraa_migration_test"));
  assert.throws(() => assertDevDatabaseUrl("postgresql://postgres@db.example.com:54329/nuweraa_dev"));
  assert.throws(() => assertDevDatabaseUrl("postgresql://postgres@127.0.0.1:54329/nuweraa_dev?dbname=nuweraa"));
  assert.equal(
    assertDevDatabaseUrl("postgresql://nuweraa_app@127.0.0.1:54329/nuweraa_dev?schema=public"),
    "nuweraa_dev",
  );
});

test("seedDevDatabase verifies server-side current_database() is nuweraa_dev before any write", async () => {
  for (const blockedDb of ["nuweraa", "nuweraa_mvp", "nuweraa_audit_test_20261203", "nuweraa_migration_test"]) {
    const executed = [];
    const mockPool = {
      async connect() {
        return {
          async query(sql) {
            executed.push(String(sql).trim());
            if (String(sql).includes("current_database()")) {
              return { rows: [{ db_name: blockedDb }] };
            }
            return { rows: [] };
          },
          release() {},
        };
      },
    };
    await assert.rejects(
      () => seedDevDatabase(mockPool),
      new RegExp(`Refusing to seed non-dev active session database: "${blockedDb}"`),
    );
    assert.equal(executed.some((sql) => sql.startsWith("INSERT")), false);
    assert.equal(executed.includes("ROLLBACK"), true);
  }
});
