import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class KpiService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Retrieves KPI definitions for the user's organization.
   */
  async findAllDefinitions(user: UserContext) {
    const orgId = user.organizationId;
    return this.prisma.kpi_definitions.findMany({
      where: user.roles.includes('SUPER_ADMIN') ? {} : { organization_id: orgId },
      include: {
        kpi_formula_versions: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Retrieves single KPI definition details with target and assignment configurations.
   */
  async findOneDefinition(id: string, user: UserContext) {
    const kpi = await this.prisma.kpi_definitions.findUnique({
      where: { id },
      include: {
        kpi_formula_versions: true,
        kpi_assignments: {
          include: {
            kpi_targets: true,
            kpi_observations: true,
            kpi_statuses: true,
          },
        },
      },
    });

    if (!kpi) {
      throw new NotFoundException(`KPI definition ${id} not found.`);
    }

    if (!user.roles.includes('SUPER_ADMIN') && kpi.organization_id !== user.organizationId) {
      throw new ForbiddenException('Access denied: KPI belongs to another organization.');
    }

    return kpi;
  }

  /**
   * Retrieves live dashboard KPI rows from v_kpi_dashboard view,
   * strictly enforcing server-derived organization and role scope boundaries.
   */
  async getDashboardKpis(user: UserContext) {
    const orgId = user.organizationId;

    if (user.roles.includes('SUPER_ADMIN') || user.roles.includes('ADMIN')) {
      // Full organization or unit level visibility
      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT * FROM v_kpi_dashboard 
        WHERE organization_id = ${orgId}::uuid
      `;
      return {
        scope: user.roles.includes('SUPER_ADMIN') ? 'ORGANIZATION_ALL' : 'ORGANIZATION_ADMIN',
        count: rows.length,
        items: rows,
      };
    }

    if (user.roles.includes('TEAM_LEADER')) {
      // Find team leader assigned teams
      const leaderAssignments = await this.prisma.team_leader_assignments.findMany({
        where: { team_leader_id: user.id, status: 'ACTIVE' },
        select: { team_id: true },
      });
      const teamIds = leaderAssignments.map((a: any) => a.team_id);

      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT * FROM v_kpi_dashboard 
        WHERE organization_id = ${orgId}::uuid
          AND (team_scope_id = ANY(${teamIds}::uuid[]) OR member_scope_id = ${user.id}::uuid)
      `;
      return {
        scope: 'TEAM_LEADER',
        count: rows.length,
        items: rows,
      };
    }

    if (user.roles.includes('MEMBER')) {
      // Member-only personal observation or team-wide KPI
      const memberships = await this.prisma.team_memberships.findMany({
        where: { member_id: user.id, status: 'ACTIVE' },
        select: { team_id: true },
      });
      const memberTeamIds = memberships.map((m: any) => m.team_id);

      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT * FROM v_kpi_dashboard 
        WHERE organization_id = ${orgId}::uuid
          AND (member_scope_id = ${user.id}::uuid 
               OR (team_scope_id = ANY(${memberTeamIds}::uuid[]) AND scope_type = 'TEAM'))
      `;
      return {
        scope: 'MEMBER',
        count: rows.length,
        items: rows,
      };
    }

    throw new ForbiddenException('User has no valid operational role for dashboard access.');
  }

  /**
   * Retrieves assignments for user organization.
   */
  async getAssignments(user: UserContext) {
    return this.prisma.kpi_assignments.findMany({
      where: user.roles.includes('SUPER_ADMIN') ? {} : { organization_id: user.organizationId },
      include: {
        kpi_definitions: { select: { name: true, formula: true, unit: true } },
        kpi_targets: true,
        kpi_statuses: true,
      },
    });
  }

  /**
   * Retrieves observations and calculated statuses.
   */
  async getObservations(user: UserContext) {
    const assignments = await this.prisma.kpi_assignments.findMany({
      where: user.roles.includes('SUPER_ADMIN') ? {} : { organization_id: user.organizationId },
      select: { id: true },
    });
    const assignmentIds = assignments.map((a: any) => a.id);

    return this.prisma.kpi_observations.findMany({
      where: { assignment_id: { in: assignmentIds } },
      include: {
        kpi_statuses: true,
        kpi_breaches: true,
      },
      orderBy: { calculated_at: 'desc' },
    });
  }
}
