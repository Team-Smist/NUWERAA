import "reflect-metadata";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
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
    expect(provisioned.provisioningAttempt?.state).toBe("COMPLETED");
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

    // Cross-tenant parent OU & Team creation must fail cleanly with ForbiddenException
    await expect(
      tenancy.createOrganizationUnit(actorB, {
        name: "Cross-Tenant Child",
        parentUnitId: rootA.id,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      tenancy.createTeam(actorB, {
        name: "Cross-Tenant Team",
        organizationUnitId: childA.id,
      }),
    ).rejects.toThrow(ForbiddenException);

    const orgBUnits = await tenancy.listOrganizationUnits(actorB);
    expect(orgBUnits.length).toBe(0);
  });

  it("enforces server-verified payment restoration, scope isolation, malformed parentUnitId, audit redaction, and TeamLeaderAssignment in PostgreSQL", async () => {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
    const provisioned = await tenancy.createAndProvisionTenant(platformSuperAdmin, {
      tenantCode: `PR80-${suffix}`,
      contactEmail: `pr80-${suffix}@retail.example`,
      organizationName: `PR80 Org ${suffix}`,
      timezone: "Asia/Colombo",
    });
    createdTenantIds.push(provisioned.tenant.id);

    // 1. TENANT-scoped PLATFORM_SUPER_ADMIN cannot mutate out-of-scope tenant
    const scopedPsa: ResolvedPlatformActorContext = {
      ...platformSuperAdmin,
      scopeType: "TENANT",
      tenantScopeIds: [randomUUID()],
    };
    await expect(
      tenancy.transitionTenantLifecycle(scopedPsa, provisioned.tenant.id, {
        targetState: "SUSPENDED",
        suspensionReason: "PLATFORM_POLICY",
        reason: "Out of scope attempt",
      }),
    ).rejects.toThrow(ForbiddenException);

    // 2. Suspend for PAYMENT_FAILURE with sensitive token in reason -> redacted in AuditEvent
    const suspended = await tenancy.transitionTenantLifecycle(
      platformSuperAdmin,
      provisioned.tenant.id,
      {
        targetState: "SUSPENDED",
        suspensionReason: "PAYMENT_FAILURE",
        reason: "Authorization: Bearer tok_live_987654",
      },
    );
    expect(suspended.lifecycleState).toBe("SUSPENDED");
    expect(suspended.updatedAt).toBeTruthy();

    const auditRow = await prisma.auditEvent.findFirst({
      where: {
        tenantId: provisioned.tenant.id,
        action: "TENANT_LIFECYCLE_SUSPENDED",
      },
      orderBy: { occurredAt: "desc" },
    });
    expect(String(auditRow?.reason ?? "")).not.toContain("tok_live_987654");
    expect(String(auditRow?.reason ?? "")).toContain("[REDACTED]");

    // 3. Restoration without Subscription + PaymentAttempt is rejected (409)
    await expect(
      tenancy.transitionTenantLifecycle(platformSuperAdmin, provisioned.tenant.id, {
        targetState: "ACTIVE",
        restoredByPlatformSuperAdmin: true,
        reason: "Attempt without server payment evidence",
      } as never),
    ).rejects.toThrow(ConflictException);

    // 4. Create Plan, PlanVersion, ACTIVE Subscription, SUCCEEDED PaymentAttempt -> restoration succeeds
    const plan = await prisma.plan.create({
      data: {
        id: randomUUID(),
        code: `PLAN-${suffix}`,
        displayName: "Standard Plan",
        status: "ACTIVE",
        createdAt: new Date(),
      },
    });
    const planVersion = await prisma.planVersion.create({
      data: {
        id: randomUUID(),
        planId: plan.id,
        versionNo: 1,
        billingFrequency: "MONTHLY",
        currency: "USD",
        priceAmount: 49,
        trialDays: 7,
        featureLimits: {},
        usageLimits: {},
        effectiveFrom: new Date(Date.now() - 86_400_000),
        status: "ACTIVE",
      },
    });
    const subscription = await prisma.subscription.create({
      data: {
        id: randomUUID(),
        tenantId: provisioned.tenant.id,
        planVersionId: planVersion.id,
        status: "ACTIVE",
        startedAt: new Date(Date.now() - 86_400_000),
        cancelAtPeriodEnd: false,
      },
    });
    await prisma.paymentAttempt.create({
      data: {
        id: randomUUID(),
        subscriptionId: subscription.id,
        attemptNo: 1,
        amount: 49,
        currency: "USD",
        status: "SUCCEEDED",
        attemptedAt: new Date(),
      },
    });

    const restored = await tenancy.transitionTenantLifecycle(
      platformSuperAdmin,
      provisioned.tenant.id,
      {
        targetState: "ACTIVE",
        reason: "Verified PayHere payment cleared",
      },
    );
    expect(restored.lifecycleState).toBe("ACTIVE");

    // 5. Malformed parentUnitId (400) & TeamLeaderAssignment population
    const userId = randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        organizationId: provisioned.organization.id,
        displayName: "SA PR80",
        email: `sa-pr80-${suffix}@retail.example`,
        passwordHash: "scrypt$16384$8$1$00$00",
        accountStatus: "ACTIVE",
        mfaStatus: "ENABLED",
        createdAt: new Date(),
      },
    });
    const saActor: ResolvedCustomerActorContext = {
      domain: "CUSTOMER",
      actorId: userId,
      tenantId: provisioned.tenant.id,
      organizationId: provisioned.organization.id,
      role: "SUPER_ADMIN",
      organizationUnitScopeIds: [],
      teamScopeIds: [],
      permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER"],
    };

    await expect(
      tenancy.createOrganizationUnit(saActor, {
        name: "Bad Parent",
        parentUnitId: "   ",
      }),
    ).rejects.toThrow(BadRequestException);

    const rootUnit = await tenancy.createOrganizationUnit(saActor, {
      name: "Root Store",
    });
    const team = await tenancy.createTeam(saActor, {
      name: "Store Ops",
      organizationUnitId: rootUnit.id,
    });
    await prisma.teamLeaderAssignment.create({
      data: {
        id: randomUUID(),
        teamId: team.id,
        teamLeaderUserId: userId,
        assignedByUserId: userId,
        startAt: new Date(Date.now() - 60_000),
        endAt: null,
        status: "ACTIVE",
      },
    });

    const teams = await tenancy.listTeams(saActor);
    expect(teams).toHaveLength(1);
    expect(teams[0]?.activeTeamLeaderUserId).toBe(userId);
  });
});
