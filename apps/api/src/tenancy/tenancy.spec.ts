import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  PERMANENT_TENANT_DELETION_EXECUTION_STATE,
  ResolvedCustomerActorContext,
  ResolvedPlatformActorContext,
} from "@nuweraa/shared";
import { CustomerAuthService } from "../auth";
import { PrismaService } from "../prisma/prisma.service";
import { TenancyService } from "./tenancy.service";

const PLATFORM_SUPER_ADMIN: ResolvedPlatformActorContext = {
  domain: "PLATFORM",
  actorId: "11111111-1111-4111-8111-111111111111",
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

const TENANT_A_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ORG_A_ID = "10000000-0000-4000-8000-000000000001";
const ORG_B_ID = "20000000-0000-4000-8000-000000000002";

const OU_ROOT_A = "30000000-0000-4000-8000-000000000001";
const OU_CHILD_A = "30000000-0000-4000-8000-000000000002";
const OU_OTHER_A = "30000000-0000-4000-8000-000000000003";
const OU_ORG_B = "40000000-0000-4000-8000-000000000001";

const TEAM_IN_CHILD_A = "50000000-0000-4000-8000-000000000001";
const TEAM_IN_OTHER_A = "50000000-0000-4000-8000-000000000002";

function makeCustomerActor(
  overrides: Partial<ResolvedCustomerActorContext> = {},
): ResolvedCustomerActorContext {
  return {
    domain: "CUSTOMER",
    actorId: "99999999-9999-4999-8999-999999999999",
    tenantId: TENANT_A_ID,
    organizationId: ORG_A_ID,
    role: "SUPER_ADMIN",
    permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER"],
    organizationUnitScopeIds: [],
    teamScopeIds: [],
    ...overrides,
  };
}

function createMockContext() {
  const tenants = new Map<string, any>();
  const organizations = new Map<string, any>();
  const attempts = new Map<string, any[]>();
  const deletionRequests = new Map<string, any>();
  const organizationUnits = new Map<string, any>();
  const teams = new Map<string, any>();
  const auditEvents: any[] = [];
  const subscriptions = new Map<string, any>();
  const paymentAttempts = new Map<string, any[]>();
  const customerInvitations = new Map<string, any>();
  const teamLeaderAssignments = new Map<string, any[]>();

  const prismaMock: any = {
    tenant: {
      findUnique: jest.fn(async ({ where, include }: any) => {
        let found: any = null;
        if (where.id) {
          found = tenants.get(where.id) ?? null;
        } else if (where.tenantCode) {
          for (const t of tenants.values()) {
            if (t.tenantCode === where.tenantCode) {
              found = t;
              break;
            }
          }
        }
        if (!found) return null;
        const org =
          Array.from(organizations.values()).find(
            (o) => o.tenantId === found.id,
          ) ?? null;
        return {
          ...found,
          ...(include?.organizationByTenantId
            ? { organizationByTenantId: org }
            : {}),
          ...(include?.tenantProvisioningAttemptByTenantId
            ? {
                tenantProvisioningAttemptByTenantId:
                  attempts.get(found.id) ?? [],
              }
            : {}),
        };
      }),
      findMany: jest.fn(async ({ where }: any = {}) => {
        const ids: string[] | undefined = where?.id?.in;
        const list = Array.from(tenants.values()).filter((t) =>
          ids ? ids.includes(t.id) : true,
        );
        return list.map((t) => ({
          ...t,
          organizationByTenantId:
            Array.from(organizations.values()).find(
              (o) => o.tenantId === t.id,
            ) ?? null,
        }));
      }),
      create: jest.fn(async ({ data }: any) => {
        tenants.set(data.id, { ...data });
        return { ...data };
      }),
      update: jest.fn(async ({ where, data, include }: any) => {
        const existing = tenants.get(where.id);
        const updated = { ...existing, ...data };
        tenants.set(where.id, updated);
        const org =
          Array.from(organizations.values()).find(
            (o) => o.tenantId === updated.id,
          ) ?? null;
        return {
          ...updated,
          ...(include?.organizationByTenantId
            ? { organizationByTenantId: org }
            : {}),
        };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const existing = tenants.get(where.id);
        if (!existing) return { count: 0 };
        if (
          where.lifecycleState !== undefined &&
          existing.lifecycleState !== where.lifecycleState
        ) {
          return { count: 0 };
        }
        if (
          where.suspensionReason !== undefined &&
          existing.suspensionReason !== where.suspensionReason
        ) {
          return { count: 0 };
        }
        tenants.set(where.id, { ...existing, ...data });
        return { count: 1 };
      }),
    },
    tenantProvisioningAttempt: {
      create: jest.fn(async ({ data }: any) => {
        const list = attempts.get(data.tenantId) ?? [];
        list.push({ ...data });
        attempts.set(data.tenantId, list);
        return { ...data };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        for (const [tid, list] of attempts.entries()) {
          const idx = list.findIndex((a) => a.id === where.id);
          if (idx >= 0) {
            list[idx] = { ...list[idx], ...data };
            attempts.set(tid, list);
            return { ...list[idx] };
          }
        }
        return null;
      }),
    },
    tenantDeletionRequest: {
      create: jest.fn(async ({ data }: any) => {
        deletionRequests.set(data.id, { ...data });
        return { ...data };
      }),
    },
    organization: {
      create: jest.fn(async ({ data }: any) => {
        organizations.set(data.id, { ...data });
        return { ...data };
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const org = organizations.get(where.id);
        if (!org || (where.tenantId && org.tenantId !== where.tenantId)) {
          return null;
        }
        return {
          ...org,
          tenantByTenantId: tenants.get(org.tenantId) ?? null,
        };
      }),
    },
    organizationUnit: {
      findUnique: jest.fn(async ({ where }: any) => {
        return organizationUnits.get(where.id) ?? null;
      }),
      findMany: jest.fn(async ({ where }: any) => {
        return Array.from(organizationUnits.values()).filter((u) =>
          where?.organizationId ? u.organizationId === where.organizationId : true,
        );
      }),
      create: jest.fn(async ({ data }: any) => {
        organizationUnits.set(data.id, { ...data });
        return { ...data };
      }),
    },
    team: {
      findMany: jest.fn(async ({ where, include }: any) => {
        return Array.from(teams.values())
          .filter((t) =>
            where?.organizationId ? t.organizationId === where.organizationId : true,
          )
          .map((t) => ({
            ...t,
            ...(include?.teamLeaderAssignmentByTeamId
              ? {
                  teamLeaderAssignmentByTeamId: (
                    teamLeaderAssignments.get(t.id) ?? []
                  ).filter((a) =>
                    include.teamLeaderAssignmentByTeamId?.where?.status
                      ? a.status ===
                        include.teamLeaderAssignmentByTeamId.where.status
                      : true,
                  ),
                }
              : {}),
          }));
      }),
      create: jest.fn(async ({ data }: any) => {
        teams.set(data.id, { ...data });
        return { ...data };
      }),
    },
    subscription: {
      findFirst: jest.fn(async ({ where }: any) => {
        const statuses: string[] | undefined = where?.status?.in;
        for (const sub of subscriptions.values()) {
          if (where?.tenantId && sub.tenantId !== where.tenantId) continue;
          if (statuses && !statuses.includes(sub.status)) continue;
          return sub;
        }
        return null;
      }),
    },
    paymentAttempt: {
      findFirst: jest.fn(async ({ where }: any) => {
        const statuses: string[] | undefined = where?.status?.in;
        const list = [...(paymentAttempts.get(where?.subscriptionId) ?? [])].sort(
          (a, b) => (b.attemptNo ?? 0) - (a.attemptNo ?? 0),
        );
        for (const attempt of list) {
          if (statuses && !statuses.includes(attempt.status)) continue;
          return attempt;
        }
        return null;
      }),
    },
    customerInvitation: {
      findFirst: jest.fn(async ({ where }: any) => {
        const now = new Date();
        const matchesOr = (inv: any, clauses: any[]): boolean =>
          clauses.some((clause) => {
            if (clause.status?.in && !clause.status.in.includes(inv.status)) {
              return false;
            }
            if (typeof clause.status === "string" && inv.status !== clause.status) {
              return false;
            }
            if (
              clause.expiresAt?.gt &&
              (!inv.expiresAt || new Date(inv.expiresAt) <= new Date(clause.expiresAt.gt))
            ) {
              return false;
            }
            return true;
          });

        const matching = Array.from(customerInvitations.values())
          .filter((inv) => {
            if (
              where?.organizationId &&
              inv.organizationId !== where.organizationId
            ) {
              return false;
            }
            if (
              where?.intendedRole &&
              inv.intendedRole !== where.intendedRole
            ) {
              return false;
            }
            if (where?.status?.in && !where.status.in.includes(inv.status)) {
              return false;
            }
            if (Array.isArray(where?.OR) && !matchesOr(inv, where.OR)) {
              return false;
            }
            return inv.expiresAt ? new Date(inv.expiresAt) > new Date(0) && now !== undefined : true;
          })
          .sort(
            (a, b) =>
              new Date(b.expiresAt ?? 0).getTime() -
              new Date(a.expiresAt ?? 0).getTime(),
          );
        return matching[0] ?? null;
      }),
    },
    user: {
      findFirst: jest.fn(async () => null),
    },
    auditEvent: {
      findFirst: jest.fn(async ({ where }: any) => {
        const matching = auditEvents.filter((e) => {
          if (where?.tenantId && e.tenantId !== where.tenantId) return false;
          if (where?.resourceType && e.resourceType !== where.resourceType) {
            return false;
          }
          if (where?.resourceId && e.resourceId !== where.resourceId) {
            return false;
          }
          if (where?.outcome && e.outcome !== where.outcome) return false;
          if (typeof where?.action === "string" && e.action !== where.action) {
            return false;
          }
          if (where?.action?.in && !where.action.in.includes(e.action)) {
            return false;
          }
          if (
            where?.action?.startsWith &&
            !String(e.action ?? "").startsWith(where.action.startsWith)
          ) {
            return false;
          }
          return true;
        });
        return matching.length > 0 ? matching[matching.length - 1] : null;
      }),
      create: jest.fn(async ({ data }: any) => {
        auditEvents.push({ ...data });
        return { id: `aud-${auditEvents.length}`, ...data };
      }),
    },
  };

  prismaMock.$transaction = jest.fn(async (fn: any, _options?: any) =>
    fn(prismaMock),
  );

  const customerAuthMock = {
    createInitialSuperAdminInvitationByPlatformOperator: jest.fn(
      async (_actor: any, params: any) => {
        const invitationId = `inv-${String(customerInvitations.size + 1).padStart(4, "0")}`;
        const expiresAt = new Date(Date.now() + 86400_000);
        customerInvitations.set(invitationId, {
          id: invitationId,
          organizationId: params.organizationId,
          inviteeEmail: params.email,
          intendedRole: "SUPER_ADMIN",
          status: "PENDING",
          expiresAt,
        });
        return {
          response: {
            invitationId,
            actorDomain: "CUSTOMER" as const,
            email: params.email,
            targetRole: "SUPER_ADMIN" as const,
            expiresAt: expiresAt.toISOString(),
          },
          rawInvitationToken: "cinv_mock_token",
        };
      },
    ),
  };

  const service = new TenancyService(
    prismaMock as unknown as PrismaService,
    customerAuthMock as unknown as CustomerAuthService,
  );

  return {
    service,
    prismaMock,
    customerAuthMock,
    stores: {
      tenants,
      organizations,
      attempts,
      deletionRequests,
      organizationUnits,
      teams,
      auditEvents,
      subscriptions,
      paymentAttempts,
      customerInvitations,
      teamLeaderAssignments,
    },
  };
}

describe("TenancyService (Member 01 Domain Foundation)", () => {
  it("provisions a 1:1 Tenant + Organization with distinct UUIDs, audit events, and initial Super Admin invitation", async () => {
    const { service, customerAuthMock, stores } = createMockContext();

    const result = await service.createAndProvisionTenant(PLATFORM_SUPER_ADMIN, {
      tenantCode: "retail_lk",
      contactEmail: "Owner@Retail.lk",
      organizationName: "Retail Lanka Pvt Ltd",
      timezone: "Asia/Colombo",
      initialSuperAdminEmail: "Admin@Retail.lk",
    });

    expect(result.tenant.code).toBe("RETAIL_LK");
    expect(result.tenant.lifecycleState).toBe("ACTIVE");
    expect(result.organization.id).toBeTruthy();
    expect(result.tenant.id).toBeTruthy();
    expect(result.tenant.id).not.toBe(result.organization.id);
    expect(result.tenant.organizationId).toBe(result.organization.id);
    expect(result.provisioningAttempt?.state).toBe("COMPLETED");
    expect(result.initialSuperAdminInvitation?.email).toBe("admin@retail.lk");
    expect(
      customerAuthMock.createInitialSuperAdminInvitationByPlatformOperator,
    ).toHaveBeenCalledTimes(1);

    const actions = stores.auditEvents.map((e) => e.action);
    expect(actions).toEqual(["TENANT_CREATED", "TENANT_PROVISIONED"]);
    expect(stores.auditEvents[0].actorDomain).toBe("PLATFORM");

    // Idempotent retry returns existing tenant/org without creating duplicates
    const retry = await service.createAndProvisionTenant(PLATFORM_SUPER_ADMIN, {
      tenantCode: "RETAIL_LK",
      contactEmail: "owner@retail.lk",
      organizationName: "Retail Lanka Pvt Ltd",
    });
    expect(retry.tenant.id).toBe(result.tenant.id);
    expect(stores.tenants.size).toBe(1);
    expect(stores.organizations.size).toBe(1);
  });

  it("enforces D-034 TENANT-scoped platform operator isolation on listTenants and getTenantDetail", async () => {
    const { service, stores } = createMockContext();
    const now = new Date();
    stores.tenants.set(TENANT_A_ID, {
      id: TENANT_A_ID,
      tenantCode: "TENANT_A",
      contactEmail: "a@example.com",
      lifecycleState: "ACTIVE",
      suspensionReason: null,
      createdAt: now,
      activatedAt: now,
      deactivatedAt: null,
    });
    stores.tenants.set(TENANT_B_ID, {
      id: TENANT_B_ID,
      tenantCode: "TENANT_B",
      contactEmail: "b@example.com",
      lifecycleState: "ACTIVE",
      suspensionReason: null,
      createdAt: now,
      activatedAt: now,
      deactivatedAt: null,
    });

    const supportScopedToA: ResolvedPlatformActorContext = {
      domain: "PLATFORM",
      actorId: "22222222-2222-4222-8222-222222222222",
      role: "SUPPORT_AGENT",
      scopeType: "TENANT",
      tenantScopeIds: [TENANT_A_ID],
      permissionCodes: ["VIEW"],
    };

    const list = await service.listTenants(supportScopedToA);
    expect(list.map((t) => t.id)).toEqual([TENANT_A_ID]);

    const detailA = await service.getTenantDetail(supportScopedToA, TENANT_A_ID);
    expect(detailA.id).toBe(TENANT_A_ID);

    await expect(
      service.getTenantDetail(supportScopedToA, TENANT_B_ID),
    ).rejects.toThrow(ForbiddenException);
  });

  it("enforces D-042 lifecycle state machine and blocks transitions out of terminal DEACTIVATED", async () => {
    const { service, stores } = createMockContext();
    const now = new Date();
    stores.tenants.set(TENANT_A_ID, {
      id: TENANT_A_ID,
      tenantCode: "TENANT_A",
      contactEmail: "a@example.com",
      lifecycleState: "ACTIVE",
      suspensionReason: null,
      createdAt: now,
      activatedAt: now,
      deactivatedAt: null,
    });

    const suspended = await service.transitionTenantLifecycle(
      PLATFORM_SUPER_ADMIN,
      TENANT_A_ID,
      {
        targetState: "SUSPENDED",
        suspensionReason: "PAYMENT_FAILURE",
        reason: "Invoice overdue",
      },
    );
    expect(suspended.lifecycleState).toBe("SUSPENDED");
    expect(suspended.suspensionReason).toBe("PAYMENT_FAILURE");

    stores.subscriptions.set("sub-lifecycle-a", {
      id: "sub-lifecycle-a",
      tenantId: TENANT_A_ID,
      status: "ACTIVE",
    });
    stores.paymentAttempts.set("sub-lifecycle-a", [
      { id: "pay-lifecycle-a", subscriptionId: "sub-lifecycle-a", status: "SUCCEEDED" },
    ]);

    const restored = await service.transitionTenantLifecycle(
      PLATFORM_SUPER_ADMIN,
      TENANT_A_ID,
      {
        targetState: "ACTIVE",
        reason: "Payment verified",
      },
    );
    expect(restored.lifecycleState).toBe("ACTIVE");
    expect(restored.suspensionReason).toBeNull();

    const deactivated = await service.transitionTenantLifecycle(
      PLATFORM_SUPER_ADMIN,
      TENANT_A_ID,
      {
        targetState: "DEACTIVATED",
        reason: "Customer offboarded",
      },
    );
    expect(deactivated.lifecycleState).toBe("DEACTIVATED");

    await expect(
      service.transitionTenantLifecycle(PLATFORM_SUPER_ADMIN, TENANT_A_ID, {
        targetState: "ACTIVE",
        reason: "Attempt reactivation",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("enforces D-035 deletion request gate and always blocks permanent deletion execution", async () => {
    const { service, stores } = createMockContext();
    const now = new Date();
    stores.tenants.set(TENANT_A_ID, {
      id: TENANT_A_ID,
      tenantCode: "TENANT_A",
      contactEmail: "a@example.com",
      lifecycleState: "DEACTIVATED",
      suspensionReason: null,
      createdAt: now,
      activatedAt: now,
      deactivatedAt: now,
    });

    const req = await service.requestTenantDeletion(
      PLATFORM_SUPER_ADMIN,
      TENANT_A_ID,
      { reason: "GDPR closure request" },
    );
    expect(req.executionGate).toBe(PERMANENT_TENANT_DELETION_EXECUTION_STATE);
    expect(req.status).toBe("REQUESTED");

    await expect(
      service.executePermanentTenantDeletion(
        PLATFORM_SUPER_ADMIN,
        TENANT_A_ID,
        req.id,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(
      stores.auditEvents.some(
        (e) =>
          e.action === "TENANT_PERMANENT_DELETION_EXECUTION_BLOCKED" &&
          e.outcome === "DENIED",
      ),
    ).toBe(true);
  });

  it("enforces OrganizationUnit & Team role boundaries, descendant OU scope, and cross-tenant IDOR protection", async () => {
    const { service, stores } = createMockContext();
    const now = new Date();

    stores.tenants.set(TENANT_A_ID, {
      id: TENANT_A_ID,
      tenantCode: "TENANT_A",
      contactEmail: "a@example.com",
      lifecycleState: "ACTIVE",
      suspensionReason: null,
      createdAt: now,
      activatedAt: now,
      deactivatedAt: null,
    });
    stores.organizations.set(ORG_A_ID, {
      id: ORG_A_ID,
      tenantId: TENANT_A_ID,
      name: "Org A",
      industry: "Retail",
      timezone: "Asia/Colombo",
      status: "ACTIVE",
      createdAt: now,
    });
    stores.organizations.set(ORG_B_ID, {
      id: ORG_B_ID,
      tenantId: TENANT_B_ID,
      name: "Org B",
      industry: "Retail",
      timezone: "UTC",
      status: "ACTIVE",
      createdAt: now,
    });

    stores.organizationUnits.set(OU_ROOT_A, {
      id: OU_ROOT_A,
      organizationId: ORG_A_ID,
      parentUnitId: null,
      name: "Western Province",
      unitType: "REGION",
      status: "ACTIVE",
      createdAt: now,
    });
    stores.organizationUnits.set(OU_CHILD_A, {
      id: OU_CHILD_A,
      organizationId: ORG_A_ID,
      parentUnitId: OU_ROOT_A,
      name: "Colombo Branch",
      unitType: "BRANCH",
      status: "ACTIVE",
      createdAt: now,
    });
    stores.organizationUnits.set(OU_OTHER_A, {
      id: OU_OTHER_A,
      organizationId: ORG_A_ID,
      parentUnitId: null,
      name: "Central Province",
      unitType: "REGION",
      status: "ACTIVE",
      createdAt: now,
    });
    stores.organizationUnits.set(OU_ORG_B, {
      id: OU_ORG_B,
      organizationId: ORG_B_ID,
      parentUnitId: null,
      name: "Tenant B Unit",
      unitType: "REGION",
      status: "ACTIVE",
      createdAt: now,
    });

    stores.teams.set(TEAM_IN_CHILD_A, {
      id: TEAM_IN_CHILD_A,
      organizationId: ORG_A_ID,
      organizationUnitId: OU_CHILD_A,
      name: "Checkout Team",
      status: "ACTIVE",
      createdAt: now,
    });
    stores.teams.set(TEAM_IN_OTHER_A, {
      id: TEAM_IN_OTHER_A,
      organizationId: ORG_A_ID,
      organizationUnitId: OU_OTHER_A,
      name: "Kandy Team",
      status: "ACTIVE",
      createdAt: now,
    });

    const superAdminA = makeCustomerActor({ role: "SUPER_ADMIN" });
    const adminScopedToRootA = makeCustomerActor({
      role: "ADMIN",
      organizationUnitScopeIds: [OU_ROOT_A],
    });
    const teamLeaderA = makeCustomerActor({
      role: "TEAM_LEADER",
      teamScopeIds: [TEAM_IN_CHILD_A],
    });
    const memberA = makeCustomerActor({
      role: "MEMBER",
      teamScopeIds: [TEAM_IN_CHILD_A],
    });

    // 1. SUPER_ADMIN sees full org; ADMIN sees root + child; TEAM_LEADER sees active team
    const fullCtx = await service.getOrganizationContext(superAdminA);
    expect(fullCtx.organizationUnits).toHaveLength(3);
    expect(fullCtx.teams).toHaveLength(2);

    const adminCtx = await service.getOrganizationContext(adminScopedToRootA);
    expect(adminCtx.organizationUnits.map((u) => u.id)).toEqual([
      OU_ROOT_A,
      OU_CHILD_A,
    ]);
    expect(adminCtx.teams.map((t) => t.id)).toEqual([TEAM_IN_CHILD_A]);

    const leaderTeams = await service.listTeams(teamLeaderA);
    expect(leaderTeams.map((t) => t.id)).toEqual([TEAM_IN_CHILD_A]);

    // 2. ADMIN in-scope descendant OU team creation succeeds; out-of-scope OU denied
    const createdTeam = await service.createTeam(adminScopedToRootA, {
      name: "Cashier Team",
      organizationUnitId: OU_CHILD_A,
    });
    expect(createdTeam.organizationId).toBe(ORG_A_ID);

    await expect(
      service.createTeam(adminScopedToRootA, {
        name: "Unauthorized Kandy Team",
        organizationUnitId: OU_OTHER_A,
      }),
    ).rejects.toThrow(ForbiddenException);

    // 3. TEAM_LEADER & MEMBER denied OU and Team creation
    await expect(
      service.createOrganizationUnit(teamLeaderA, { name: "Blocked OU" }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.createTeam(teamLeaderA, {
        name: "Blocked Team",
        organizationUnitId: OU_CHILD_A,
      }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.createTeam(memberA, {
        name: "Blocked Team",
        organizationUnitId: OU_CHILD_A,
      }),
    ).rejects.toThrow(ForbiddenException);

    // 4. Cross-tenant IDOR: Tenant A actor linking/creating inside Tenant B OU -> 403
    await expect(
      service.createOrganizationUnit(superAdminA, {
        name: "Cross-Org Child",
        parentUnitId: OU_ORG_B,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.createTeam(superAdminA, {
        name: "Cross-Org Team",
        organizationUnitId: OU_ORG_B,
      }),
    ).rejects.toThrow(ForbiddenException);

    // 5. Caller-supplied tenantId/organizationId spoof rejected
    await expect(
      service.createOrganizationUnit(superAdminA, {
        name: "Spoofed OU",
        tenantId: TENANT_B_ID,
      } as any),
    ).rejects.toThrow(BadRequestException);

    // 6. Missing parent unit returns 404
    await expect(
      service.createOrganizationUnit(superAdminA, {
        name: "Orphan OU",
        parentUnitId: "99999999-0000-4000-8000-000000000000",
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it("enforces PR #80 security, concurrency, validation, redaction, and snapshot remediations", async () => {
    const { service, prismaMock, customerAuthMock, stores } = createMockContext();

    // 1. Pre-validates initialSuperAdminEmail before creating Tenant/Organization
    await expect(
      service.createAndProvisionTenant(PLATFORM_SUPER_ADMIN, {
        tenantCode: "bad_email_tenant",
        contactEmail: "owner@example.com",
        organizationName: "Bad Email Org",
        initialSuperAdminEmail: "not-an-email",
      }),
    ).rejects.toThrow(BadRequestException);
    expect(stores.tenants.size).toBe(0);
    expect(stores.organizations.size).toBe(0);

    // 2. TENANT-scoped PLATFORM_SUPER_ADMIN cannot create tenants
    const tenantScopedPsa: ResolvedPlatformActorContext = {
      ...PLATFORM_SUPER_ADMIN,
      scopeType: "TENANT",
      tenantScopeIds: [TENANT_A_ID],
    };
    await expect(
      service.createAndProvisionTenant(tenantScopedPsa, {
        tenantCode: "scoped_create",
        contactEmail: "owner@example.com",
        organizationName: "Scoped Create Org",
      }),
    ).rejects.toThrow(ForbiddenException);

    // 3. Provision without initialSuperAdminEmail -> invitationDeliveryStatus = NOT_REQUESTED
    const created = await service.createAndProvisionTenant(PLATFORM_SUPER_ADMIN, {
      tenantCode: "retry_org",
      contactEmail: "owner@retry.lk",
      organizationName: "Retry Org",
    });
    expect(created.invitationDeliveryStatus).toBe("NOT_REQUESTED");
    expect(created.provisioningAttempt?.state).toBe("COMPLETED");

    // 4. Retry with initialSuperAdminEmail resumes missing SUPER_ADMIN invitation
    const retried = await service.createAndProvisionTenant(PLATFORM_SUPER_ADMIN, {
      tenantCode: "retry_org",
      contactEmail: "owner@retry.lk",
      organizationName: "Retry Org",
      initialSuperAdminEmail: "admin@retry.lk",
    });
    expect(retried.initialSuperAdminInvitation?.email).toBe("admin@retry.lk");
    expect(retried.invitationDeliveryStatus).toBe("DISPATCHED_DEV_OUTBOX");
    expect(
      customerAuthMock.createInitialSuperAdminInvitationByPlatformOperator,
    ).toHaveBeenCalledTimes(1);

    // 5. Production env reports DELIVERY_UNAVAILABLE_PENDING_OUTBOX_ADAPTER without leaking token
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodCreated = await service.createAndProvisionTenant(
        PLATFORM_SUPER_ADMIN,
        {
          tenantCode: "prod_org",
          contactEmail: "owner@prod.lk",
          organizationName: "Prod Org",
          initialSuperAdminEmail: "admin@prod.lk",
        },
      );
      expect(prodCreated.invitationDeliveryStatus).toBe(
        "DELIVERY_UNAVAILABLE_PENDING_OUTBOX_ADAPTER",
      );
      expect(JSON.stringify(prodCreated)).not.toContain("cinv_");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    // 6. Legacy tenant without TenantProvisioningAttempt returns null on idempotent replay (no fabricated UUID)
    stores.attempts.delete(created.tenant.id);
    const noAttemptReplay = await service.createAndProvisionTenant(
      PLATFORM_SUPER_ADMIN,
      {
        tenantCode: "retry_org",
        contactEmail: "owner@retry.lk",
        organizationName: "Retry Org",
      },
    );
    expect(noAttemptReplay.provisioningAttempt).toBeNull();

    // 7. listTenants and getTenantDetail write audit events
    await service.getTenantDetail(PLATFORM_SUPER_ADMIN, created.tenant.id);
    await service.listTenants(PLATFORM_SUPER_ADMIN);
    expect(
      stores.auditEvents.some((e) => e.action === "TENANT_LIST_VIEWED"),
    ).toBe(true);
    expect(
      stores.auditEvents.some((e) => e.action === "TENANT_DETAIL_VIEWED"),
    ).toBe(true);

    // 8. TENANT-scoped operator out of scope is forbidden on lifecycle & deletion mutations
    await expect(
      service.transitionTenantLifecycle(tenantScopedPsa, created.tenant.id, {
        targetState: "SUSPENDED",
        suspensionReason: "PLATFORM_POLICY",
        reason: "Out of scope",
      }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.requestTenantDeletion(tenantScopedPsa, created.tenant.id, {
        reason: "Out of scope",
      }),
    ).rejects.toThrow(ForbiddenException);

    // 9. Suspend for PAYMENT_FAILURE and verify restoration requires server-side Subscription + PaymentAttempt
    const suspended = await service.transitionTenantLifecycle(
      PLATFORM_SUPER_ADMIN,
      created.tenant.id,
      {
        targetState: "SUSPENDED",
        suspensionReason: "PAYMENT_FAILURE",
        reason: "Authorization: Bearer secret_tok_12345 overdue",
      },
    );
    expect(suspended.lifecycleState).toBe("SUSPENDED");
    expect(suspended.updatedAt).toBeTruthy();

    const suspendAudit = stores.auditEvents.find(
      (e) =>
        e.tenantId === created.tenant.id &&
        e.action === "TENANT_LIFECYCLE_SUSPENDED",
    );
    expect(suspendAudit?.reason).not.toContain("secret_tok_12345");
    expect(suspendAudit?.reason).toContain("[REDACTED]");

    // Without Subscription + PaymentAttempt, restoration is rejected even with caller flag
    await expect(
      service.transitionTenantLifecycle(PLATFORM_SUPER_ADMIN, created.tenant.id, {
        targetState: "ACTIVE",
        restoredByPlatformSuperAdmin: true,
        reason: "Manual attempt without billing evidence",
      } as never),
    ).rejects.toThrow(ConflictException);

    // Add ACTIVE Subscription with earlier SUCCEEDED then later FAILED attempt -> stays blocked
    stores.subscriptions.set("sub-1", {
      id: "sub-1",
      tenantId: created.tenant.id,
      status: "ACTIVE",
    });
    stores.paymentAttempts.set("sub-1", [
      { id: "pay-1", subscriptionId: "sub-1", attemptNo: 1, status: "SUCCEEDED" },
      { id: "pay-2", subscriptionId: "sub-1", attemptNo: 2, status: "FAILED" },
    ]);
    await expect(
      service.transitionTenantLifecycle(PLATFORM_SUPER_ADMIN, created.tenant.id, {
        targetState: "ACTIVE",
        reason: "Earlier success should not bypass later failure",
      }),
    ).rejects.toThrow(ConflictException);

    // Add recovery SUCCEEDED attempt (attemptNo: 3) -> restoration succeeds
    stores.paymentAttempts.set("sub-1", [
      { id: "pay-1", subscriptionId: "sub-1", attemptNo: 1, status: "SUCCEEDED" },
      { id: "pay-2", subscriptionId: "sub-1", attemptNo: 2, status: "FAILED" },
      { id: "pay-3", subscriptionId: "sub-1", attemptNo: 3, status: "SUCCEEDED" },
    ]);
    const restored = await service.transitionTenantLifecycle(
      PLATFORM_SUPER_ADMIN,
      created.tenant.id,
      {
        targetState: "ACTIVE",
        reason: "Verified payment received",
      },
    );
    expect(restored.lifecycleState).toBe("ACTIVE");

    // 10. Concurrent updateMany returning count=0 throws 409 ConflictException
    prismaMock.tenant.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.transitionTenantLifecycle(PLATFORM_SUPER_ADMIN, created.tenant.id, {
        targetState: "SUSPENDED",
        suspensionReason: "PLATFORM_POLICY",
        reason: "Concurrent race simulation",
      }),
    ).rejects.toThrow(ConflictException);

    // 11. Malformed parentUnitId (empty string / non-string) rejected with 400 BadRequestException
    const superAdminRetry: ResolvedCustomerActorContext = {
      domain: "CUSTOMER",
      actorId: "33333333-3333-4333-8333-333333333333",
      tenantId: created.tenant.id,
      organizationId: created.organization.id,
      role: "SUPER_ADMIN",
      organizationUnitScopeIds: [],
      teamScopeIds: [],
      permissionCodes: ["VIEW", "CREATE", "UPDATE", "DELETE", "ADMINISTER"],
    };
    await expect(
      service.createOrganizationUnit(superAdminRetry, {
        name: "Malformed Parent",
        parentUnitId: "   ",
      }),
    ).rejects.toThrow(BadRequestException);

    // 12. Hierarchy snapshot uses RepeatableRead and populates activeTeamLeaderUserId
    const unit = await service.createOrganizationUnit(superAdminRetry, {
      name: "Colombo Branch",
    });
    const team = await service.createTeam(superAdminRetry, {
      name: "Sales Team",
      organizationUnitId: unit.id,
    });
    stores.teamLeaderAssignments.set(team.id, [
      {
        id: "tla-1",
        teamId: team.id,
        teamLeaderUserId: "44444444-4444-4444-8444-444444444444",
        status: "ACTIVE",
        startAt: new Date(Date.now() - 60_000),
        endAt: null,
      },
    ]);
    const listedTeams = await service.listTeams(superAdminRetry);
    expect(listedTeams[0]?.activeTeamLeaderUserId).toBe(
      "44444444-4444-4444-8444-444444444444",
    );
    expect(prismaMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: "RepeatableRead" }),
    );

    // 13. QA-1: Same-email replay reuses unexpired invitation; different-email replay throws 409; expired PENDING reissues
    const sameEmailReplay = await service.createAndProvisionTenant(
      PLATFORM_SUPER_ADMIN,
      {
        tenantCode: "retry_org",
        contactEmail: "owner@retry.lk",
        organizationName: "Retry Org",
        initialSuperAdminEmail: "admin@retry.lk",
      },
    );
    expect(sameEmailReplay.initialSuperAdminInvitation?.invitationId).toBe(
      retried.initialSuperAdminInvitation?.invitationId,
    );
    expect(
      customerAuthMock.createInitialSuperAdminInvitationByPlatformOperator,
    ).toHaveBeenCalledTimes(2);

    await expect(
      service.createAndProvisionTenant(PLATFORM_SUPER_ADMIN, {
        tenantCode: "retry_org",
        contactEmail: "owner@retry.lk",
        organizationName: "Retry Org",
        initialSuperAdminEmail: "other@retry.lk",
      }),
    ).rejects.toThrow(ConflictException);

    // Expire existing PENDING invitation and verify reissue
    const invRecord = stores.customerInvitations.get(
      retried.initialSuperAdminInvitation!.invitationId,
    );
    invRecord.expiresAt = new Date(Date.now() - 60_000);
    const reissued = await service.createAndProvisionTenant(
      PLATFORM_SUPER_ADMIN,
      {
        tenantCode: "retry_org",
        contactEmail: "owner@retry.lk",
        organizationName: "Retry Org",
        initialSuperAdminEmail: "admin@retry.lk",
      },
    );
    expect(reissued.initialSuperAdminInvitation?.invitationId).not.toBe(
      retried.initialSuperAdminInvitation?.invitationId,
    );

    // 14. QA-3: getTenantDetail & listTenants advance updatedAt from latest TENANT_LIFECYCLE_* event
    const futureLifecycleTs = new Date(Date.now() + 30_000);
    stores.auditEvents.push({
      tenantId: created.tenant.id,
      resourceType: "Tenant",
      resourceId: created.tenant.id,
      outcome: "SUCCESS",
      action: "TENANT_LIFECYCLE_SUSPENDED",
      occurredAt: futureLifecycleTs,
    });
    const detailWithUpdatedAt = await service.getTenantDetail(
      PLATFORM_SUPER_ADMIN,
      created.tenant.id,
    );
    expect(detailWithUpdatedAt.updatedAt).toBe(futureLifecycleTs.toISOString());
    const listWithUpdatedAt = await service.listTenants(PLATFORM_SUPER_ADMIN);
    const listedRetry = listWithUpdatedAt.find(
      (t) => t.id === created.tenant.id,
    );
    expect(listedRetry?.updatedAt).toBe(futureLifecycleTs.toISOString());

    // 15. QA-3: P2002 race on tenant.create catches conflict and replays winner idempotently
    prismaMock.tenant.findUnique.mockResolvedValueOnce(null);
    prismaMock.tenant.create.mockRejectedValueOnce({ code: "P2002" });
    const raceReplay = await service.createAndProvisionTenant(
      PLATFORM_SUPER_ADMIN,
      {
        tenantCode: "retry_org",
        contactEmail: "owner@retry.lk",
        organizationName: "Retry Org",
      },
    );
    expect(raceReplay.tenant.id).toBe(created.tenant.id);
  });
});
