import { ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { SupportTicketOwnershipValidator } from "./support-ticket-ownership.validator";

describe("SupportTicketOwnershipValidator", () => {
  let prisma: jest.Mocked<Pick<PrismaService, "user">>;
  let validator: SupportTicketOwnershipValidator;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
      } as unknown as PrismaService["user"],
    };
    validator = new SupportTicketOwnershipValidator(prisma as unknown as PrismaService);
  });

  it("allows a creator whose organization belongs to the ticket tenant", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: "user-a",
      organizationByOrganizationId: { id: "org-a", tenantId: "tenant-a" },
    } as never);

    await expect(validator.assertCreatorBelongsToTenant("user-a", "tenant-a")).resolves.toBeUndefined();
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-a" },
      select: {
        id: true,
        organizationByOrganizationId: { select: { id: true, tenantId: true } },
      },
    });
  });

  it("rejects a creator from another tenant", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: "user-b",
      organizationByOrganizationId: { id: "org-b", tenantId: "tenant-b" },
    } as never);

    await expect(
      validator.assertCreatorBelongsToTenant("user-b", "tenant-a"),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rejects missing users and users without an organization", async () => {
    prisma.user.findUnique.mockResolvedValue(null as never);
    await expect(
      validator.assertCreatorBelongsToTenant("missing-user", "tenant-a"),
    ).rejects.toBeInstanceOf(ForbiddenException);

    prisma.user.findUnique.mockResolvedValue({
      id: "user-a",
      organizationByOrganizationId: null,
    } as never);
    await expect(
      validator.assertCreatorBelongsToTenant("user-a", "tenant-a"),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rejects missing identifiers without querying the database", async () => {
    await expect(
      validator.assertCreatorBelongsToTenant("", "tenant-a"),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
