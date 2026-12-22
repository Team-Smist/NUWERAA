import test from "node:test";

/*
 * Database acceptance tests. These intentionally remain skipped until the
 * reviewed shared initial Prisma migration exists and DATABASE_URL targets a
 * disposable PostgreSQL database (never the local/shared `nuweraa` database).
 */
test.skip("Member 02 PostgreSQL persistence and tenant-isolation acceptance", async () => {
  // Setup: migrate a disposable `nuweraa_member02_test` database; seed Tenant A,
  // Tenant B, organizations, users, roles and permissions.
  // Assert: Tenant B cannot read/update Tenant A's source (IDOR/BOLA).
  // Assert: a rule and validation result reference the same Tenant A source.
  // Assert: a field mapping rejects a PhysicalField and SemanticVariable from
  // different organizations.
  // Assert: activation rejects missing/failed validation and only a resolved
  // SUPER_ADMIN approval activates the source and records actor/time.
  // Assert: all source API responses omit connectionConfig/credentialSecretRef.
});
