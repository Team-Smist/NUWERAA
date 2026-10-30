import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: UserContext) {
    if (user.roles.includes('SUPER_ADMIN')) {
      return this.prisma.organizations.findMany({
        orderBy: { name: 'asc' },
      });
    }

    // Tenant boundary: Restricted to the user's assigned organization
    return this.prisma.organizations.findMany({
      where: { id: user.organizationId },
    });
  }

  async findOne(id: string, user: UserContext) {
    // Prevent unauthorized cross-tenant data access
    if (!user.roles.includes('SUPER_ADMIN') && id !== user.organizationId) {
      throw new ForbiddenException('Access denied: Cannot access another organization context.');
    }

    const org = await this.prisma.organizations.findUnique({
      where: { id },
    });

    if (!org) {
      throw new NotFoundException(`Organization with ID ${id} not found.`);
    }

    const units = await this.prisma.organization_units.findMany({
      where: { organization_id: id },
    });

    const teams = await this.prisma.teams.findMany({
      where: { organization_id: id },
    });

    return {
      organization: org,
      units,
      teams,
    };
  }
}
