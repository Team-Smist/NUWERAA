import "reflect-metadata";
import { ForbiddenException, ConflictException } from "@nestjs/common";
import type {
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { randomUUID } from "node:crypto";
import {
  ActorContextService,
  AuthAuditService,
  AuthOutboxService,
  CustomerAuthService,
} from "../auth";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "./tenancy.service";

const testDatabaseUrl = process.env.NUWERAA_TEST_DATABASE_URL;
const ALLOWED_DB_NAME_RX = /^(nuweraa_migration_test|nuweraa_[a-z0-9_]+_test)$/i;

function assertDisposableUrl(connectionString: string): string {
  const parsed = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }
  const host = decodeURIComponent(parsed.hostname).toLowerCase();
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing non-local host: ${host}`);
  }
  const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!dbName || dbName.toLowerCase() === "nuweraa" || !ALLOWED_DB_NAME_RX.test(dbName)) {
    throw new Error(`Refusing non-disposable database: ${dbName}`);
  }
  return dbName;
}

const describeDisposable = testDatabaseUrl ? describe : describe.skip;

describeDisposable("TenancyService — Disposable PostgreSQL Integration (Member 01)", () => {
  let prisma: PrismaService;
  let tenancy: TenancyService;
  let outbox: AuthOutboxService;
  let platformSuperAdmin: ResolvedPlatformActorContext;

  const createdTenantIds: string[] = [];
  const createdOperatorIds: string[] = [];

  beforeAll(async () => {
    const dbName = assertDisposableUrl(testDatabaseUrl!);
    process.env.DATABASE_URL = testDatabaseUrl;
    prisma = new PrismaService();
    await prisma.onModuleInit();
    const ready = await prisma.isDatabaseReady();
    expect(ready).toBe(true);
    expect(dbName).toMatch(ALLOWED_DB_NAME_RX);

    outbox = new AuthOutboxService();
    const actorContext = new ActorContextService(prisma);
    const authAudit = new AuthAuditService(prisma);
    const customerAuth = new CustomerAuthService(prisma, actorContext, authAudit, outbox);
    tenancy = new TenancyService(prisma, customerAuth);

    const suffix = randomUUID().replaceAll("-", "").slice(0, 10);
    const operatorId = randomUUID();
    createdOperatorIds.push(operatorId);

    await prisma.platformOperator.create({
      data: {
        id: operatorId,
        displayName: "Platform Super Admin Integration",
        email: `tenancy-psa-${suffix}@nuweraa.test`,
        passwordHash: "scrypt$16384$8$1$00$00",
        accountStatus: "ACTIVE",
        mfaStatus: "ENABLED",
        createdAt: new Date(),
      },
    });

    platformSuperAdmin = {
      domain: "PLATFORM",
      actorId: operatorId,
      role: "PLATFORM_SUPER_ADMIN",
      scopeType: "PLATFORM",
      tenantScopeIds: [],
      permissionCodes: [
        "VIEW",
        "CREATE",
        "UPDATE",
        "DELETE",
        "EXPORT",
        "ASSIGN",
        "APPROVE",
        "ADMINISTER",
      ],
    };
  });

  afterAll(async () => {
    await prisma?.onModuleDestroy();
  });

  it("provisions 1:1 Tenant -> Organization + initial SUPER_ADMIN CustomerInvitation (DB-CR-03) and enforces D-042 / D-035", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
    const provisioned = await tenancy.createAndProvisionTenant(platformSuperAdmin, {
      tenantCode: `TEN-${suffix}`,
      contactEmail: `owner-${suffix}@retail.example`,
      organizationName: `Retail Demo Org ${suffix}`,
      timezone: "Asia/Colombo",
      initialSuperAdminEmail: `superadmin-${suffix}@retail.example`,
    });
    createdTenantIds.push(provisioned.tenant.id);

    expect(provisioned.tenant.lifecycleState).toBe("ACTIVE");
    expect(provisioned.organization.tenantId).toBe(provisioned.tenant.id);
    expect(provisioned.organization.id).not.toBe(provisioned.tenant.id);
    expect(provisioned.provisioningAttempt.state).toBe("COMPLETED");
    expect(provisioned.initialSuperAdminInvitation?.targetRole).toBe("SUPER_ADMIN");

    const persistedInvitation = await prisma.customerInvitation.findUnique({
      where: { id: provisioned.initialSuperAdminInvitation!.invitationId },
    });
    expect(persistedInvitation).toBeTruthy();
    expect(persistedInvitation?.invitedByUserId).toBeNull();
    expect(persistedInvitation?.invitedByPlatformOperatorId).toBe(platformSuperAdmin.actorId);

    const suspended = await tenancy.transitionTenantLifecycle(
      platformSuperAdmin,
      provisioned.tenant.id,
      {
        targetState: "SUSPENDED",
        suspensionReason: "PLATFORM_POLICY",
        reason: "Integration test suspension",
      },
    );
    expect(suspended.lifecycleState).toBe("SUSPENDED");

    const deletionReq = await tenancy.requestTenantDeletion(
      platformSuperAdmin,
      provisioned.tenant.id,
      { reason: "Retention gate verification" },
    );
    expect(deletionReq.executionGate).toBe("BLOCKED_UNTIL_RETENTION_POLICY_APPROVED");

    await expect(
      tenancy.executePermanentTenantDeletion(
        platformSuperAdmin,
        provisioned.tenant.id,
        deletionReq.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    const deactivated = await tenancy.transitionTenantLifecycle(
      platformSuperAdmin,
      provisioned.tenant.id,
      {
        targetState: "DEACTIVATED",
        reason: "Terminal lifecycle verification",
      },
    );
    expect(deactivated.lifecycleState).toBe("DEACTIVATED");

    await expect(
      tenancy.transitionTenantLifecycle(platformSuperAdmin, provisioned.tenant.id, {
        targetState: "ACTIVE",
        restoredByPlatformSuperAdmin: true,
        reason: "Should fail because DEACTIVATED is terminal",
      } as never),
    ).rejects.toThrow(ConflictException);

    const auditCount = await prisma.auditEvent.count({
      where: { tenantId: provisioned.tenant.id },
    });
    expect(auditCount).toBeGreaterThanOrEqual(5);
  });

  it("enforces two-tenant OrganizationUnit and Team isolation in PostgreSQL", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
    const tenantA = await tenancy.createAndProvisionTenant(platformSuperAdmin, {
      tenantCode: `ISO-A-${suffix}`,
      contactEmail: `a-${suffix}@retail.example`,
      organizationName: `Isolation Org A ${suffix}`,
    });
    const tenantB = await tenancy.createAndProvisionTenant(platformSuperAdmin, {
      tenantCode: `ISO-B-${suffix}`,
      contactEmail: `b-${suffix}@retail.example`,
      organizationName: `Isolation Org B ${suffix}`,
    });
    createdTenantIds.push(tenantA.tenant.id, tenantB.tenant.id);

    const userAId = randomUUID();
    const userBId = randomUUID();
    await prisma.user.create({
      data: {
        id: userAId,
        organizationId: tenantA.organization.id,
        displayName: "SA Tenant A",
        email: `sa-a-${suffix}@retail.example`,
        passwordHash: "scrypt$16384$8$1$00$00",
        accountStatus: "ACTIVE",
        mfaStatus: "ENABLED",
        createdAt: new Date(),
      },
    });
    await prisma.user.create({
      data: {
        id: userBId,
        organizationId: tenantB.organization.id,
        displayName: "SA Tenant B",
        email: `sa-b-${suffix}@retail.example`,
        passwordHash: "scrypt$16384$8$1$00$00",
        accountStatus: "ACTIVE",
        mfaStatus: "ENABLED",
        createdAt: new Date(),
      },
    });

    const actorA: ResolvedCustomerActorContext = {
      domain: "CUSTOMER",
      actorId: userAId,
      tenantId: tenantA.tenant.id,
      organizationId: tenantA.organization.id,
      role: "SUPER_ADMIN",
      organizationUnitScopeIds: [],
      teamScopeIds: [],
      permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT", "ASSIGN", "APPROVE", "ADMINISTER"],
    };
    const actorB: ResolvedCustomerActorContext = {
      domain: "CUSTOMER",
      actorId: userBId,
      tenantId: tenantB.tenant.id,
      organizationId: tenantB.organization.id,
      role: "SUPER_ADMIN",
      organizationUnitScopeIds: [],
      teamScopeIds: [],
      permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "EXPORT", "ASSIGN", "APPROVE", "ADMINISTER"],
    };

    const rootA = await tenancy.createOrganizationUnit(actorA, { name: "HQ A" });
    const childA = await tenancy.createOrganizationUnit(actorA, {
      name: "Region A1",
      parentUnitId: rootA.id,
    });
    const teamA = await tenancy.createTeam(actorA, {
      name: "Colombo Store Team",
      organizationUnitId: childA.id,
    });
    expect(teamA.organizationUnitId).toBe(childA.id);

    // Cross-tenant parent OU & Team creation must fail cleanly
    await expect(
      tenancy.createOrganizationUnit(actorB, {
        name: "Cross-Tenant Child",
        parentUnitId: rootA.id,
      }),
    ).rejects.toThrow();

    await expect(
      tenancy.createTeam(actorB, {
        name: "Cross-Tenant Team",
        organizationUnitId: childA.id,
      }),
    ).rejects.toThrow();

    const orgBUnits = await tenancy.listOrganizationUnits(actorB);
    expect(orgBUnits.length).toBe(0);
  });
});
