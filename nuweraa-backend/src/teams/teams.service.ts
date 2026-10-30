import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: UserContext) {
    if (user.roles.includes('SUPER_ADMIN')) {
      return this.prisma.teams.findMany({
        orderBy: { name: 'asc' },
      });
    }

    if (user.roles.includes('ADMIN')) {
      return this.prisma.teams.findMany({
        where: { organization_id: user.organizationId },
        orderBy: { name: 'asc' },
      });
    }

    // Team Leader or Member: extract assigned team IDs from assignments/memberships
    const teamScopeIds = user.roleAssignments
      .map((ra) => ra.teamScopeId)
      .filter(Boolean) as string[];

    const memberships = await this.prisma.team_memberships.findMany({
      where: { member_id: user.id, status: 'ACTIVE' },
      select: { team_id: true },
    });
    const memberTeamIds = memberships.map((m: any) => m.team_id);

    const authorizedTeamIds = Array.from(new Set([...teamScopeIds, ...memberTeamIds]));

    return this.prisma.teams.findMany({
      where: {
        organization_id: user.organizationId,
        id: { in: authorizedTeamIds },
      },
      orderBy: { name: 'asc' },
    });
  }
}
