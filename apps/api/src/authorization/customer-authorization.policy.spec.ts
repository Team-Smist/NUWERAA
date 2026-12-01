import {
  isCustomerAccessAllowed,
  type CustomerAuthorizationRequest,
} from "./customer-authorization.policy";
import type { ResolvedCustomerActorContext } from "@nuweraa/shared";

const actor: ResolvedCustomerActorContext = {
  domain: "CUSTOMER",
  actorId: "user-a",
  tenantId: "tenant-a",
  organizationId: "org-a",
  role: "ADMIN",
  permissionCodes: ["VIEW", "UPDATE"],
  organizationUnitScopeIds: ["unit-a"],
  teamScopeIds: ["team-a"],
};

function request(
  overrides: Partial<CustomerAuthorizationRequest> = {},
): CustomerAuthorizationRequest {
  return {
    actor,
    resource: {
      tenantId: "tenant-a",
      organizationId: "org-a",
      organizationUnitId: "unit-a",
      teamId: "team-a",
    },
    permission: "VIEW",
    tenantState: "ACTIVE",
    ...overrides,
  };
}

describe("isCustomerAccessAllowed", () => {
  it("allows an active same-tenant resource inside the resolved scopes", () => {
    expect(isCustomerAccessAllowed(request())).toBe(true);
  });

  it("denies cross-tenant resource substitution", () => {
    expect(
      isCustomerAccessAllowed(
        request({ resource: { tenantId: "tenant-b", organizationId: "org-a" } }),
      ),
    ).toBe(false);
  });

  it("denies cross-organization resource substitution", () => {
    expect(
      isCustomerAccessAllowed(
        request({ resource: { tenantId: "tenant-a", organizationId: "org-b" } }),
      ),
    ).toBe(false);
  });

  it("denies unit and team scope misses", () => {
    expect(
      isCustomerAccessAllowed(
        request({ resource: { tenantId: "tenant-a", organizationId: "org-a", organizationUnitId: "unit-b" } }),
      ),
    ).toBe(false);
    expect(
      isCustomerAccessAllowed(
        request({ resource: { tenantId: "tenant-a", organizationId: "org-a", teamId: "team-b" } }),
      ),
    ).toBe(false);
  });

  it("denies permissions not granted to the resolved actor", () => {
    expect(isCustomerAccessAllowed(request({ permission: "DELETE" }))).toBe(false);
  });

  it("allows only the explicitly marked VIEW surface for suspended tenants", () => {
    expect(
      isCustomerAccessAllowed(
        request({ tenantState: "SUSPENDED", suspendedReadSurface: true }),
      ),
    ).toBe(true);
    expect(
      isCustomerAccessAllowed(
        request({ tenantState: "SUSPENDED", suspendedReadSurface: false }),
      ),
    ).toBe(false);
    expect(
      isCustomerAccessAllowed(
        request({ tenantState: "SUSPENDED", permission: "UPDATE", suspendedReadSurface: true }),
      ),
    ).toBe(false);
  });

  it("denies pending, provisioning and deactivated tenants", () => {
    for (const tenantState of ["PENDING", "PROVISIONING", "DEACTIVATED"] as const) {
      expect(isCustomerAccessAllowed(request({ tenantState }))).toBe(false);
    }
  });
});
