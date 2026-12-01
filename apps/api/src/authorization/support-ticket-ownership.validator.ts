import { ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Enforces the canonical SupportTicket creator ownership path:
 * User.organizationId -> Organization.tenantId == SupportTicket.tenantId.
 *
 * Tenant IDs are compared only with Tenant IDs. Organization IDs are never
 * compared directly with Tenant IDs. Call this from every ticket create path.
 */
@Injectable()
export class SupportTicketOwnershipValidator {
  constructor(private readonly prisma: PrismaService) {}

  async assertCreatorBelongsToTenant(
    creatorUserId: string,
    ticketTenantId: string,
  ): Promise<void> {
    if (!creatorUserId || !ticketTenantId) {
      throw new ForbiddenException("Support ticket ownership could not be established");
    }

    const creator = await this.prisma.user.findUnique({
      where: { id: creatorUserId },
      select: {
        id: true,
        organizationByOrganizationId: {
          select: { id: true, tenantId: true },
        },
      },
    });

    const organization = creator?.organizationByOrganizationId;
    if (!creator || !organization || organization.tenantId !== ticketTenantId) {
      throw new ForbiddenException("Support ticket creator is outside the ticket tenant");
    }
  }
}
