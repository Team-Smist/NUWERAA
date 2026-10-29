import { Injectable, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "./prisma.service.js";

export interface AuthenticatedUserContext {
  userId: string;
  organizationId: string;
  role: "SUPER_ADMIN" | "ADMIN" | "TEAM_LEADER" | "MEMBER";
  teamId?: string;
  unitId?: string;
}

@Injectable()
export class KpiDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Retrieves dashboard KPIs strictly scoped by the authenticated user's organization and role.
   * NEVER trust client-supplied organization_id.
   */
  async getDashboardKpis(user: AuthenticatedUserContext) {
    if (!user.organizationId) {
      throw new ForbiddenException("Missing organization context.");
    }

    // Role-based scope enforcement
    if (user.role === "SUPER_ADMIN" || user.role === "ADMIN") {
      // Organization-wide or unit-wide visibility
      return this.prisma.$queryRaw`
        SELECT * FROM v_kpi_dashboard 
        WHERE organization_id = ${user.organizationId}::uuid
      `;
    }

    if (user.role === "TEAM_LEADER") {
      // Team-scoped visibility
      if (!user.teamId) {
        throw new ForbiddenException("Team Leader is not assigned to a team.");
      }
      return this.prisma.$queryRaw`
        SELECT * FROM v_kpi_dashboard 
        WHERE organization_id = ${user.organizationId}::uuid
          AND (team_scope_id = ${user.teamId}::uuid OR member_scope_id = ${user.userId}::uuid)
      `;
    }

    if (user.role === "MEMBER") {
      // Personal member-scoped or assigned team visibility
      return this.prisma.$queryRaw`
        SELECT * FROM v_kpi_dashboard 
        WHERE organization_id = ${user.organizationId}::uuid
          AND (member_scope_id = ${user.userId}::uuid 
               OR (team_scope_id = ${user.teamId}::uuid AND scope_type = 'TEAM'))
      `;
    }

    throw new ForbiddenException("Unauthorized role.");
  }
}
