import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: UserContext) {
    const orgId = user.organizationId;

    // Filter assignments that belong to the user's organization
    const orgAssignments = await this.prisma.kpi_assignments.findMany({
      where: user.roles.includes('SUPER_ADMIN') ? {} : { organization_id: orgId },
      select: { id: true },
    });
    const assignmentIds = orgAssignments.map((a: any) => a.id);

    return this.prisma.alerts.findMany({
      where: {
        assignment_id: { in: assignmentIds },
      },
      include: {
        kpi_assignments: {
          select: {
            scope_type: true,
            kpi_definitions: { select: { name: true, unit: true } },
          },
        },
        kpi_observations: {
          select: { period: true, value: true, data_freshness: true },
        },
        kpi_breaches: {
          select: { breach_type: true, detected_at: true },
        },
      },
      orderBy: { created_at: 'desc' },
    });
  }

  async findOne(id: string, user: UserContext) {
    const alert = await this.prisma.alerts.findUnique({
      where: { id },
      include: {
        kpi_assignments: {
          include: {
            kpi_definitions: true,
          },
        },
        kpi_observations: true,
        kpi_breaches: true,
        alert_escalations: true,
        root_cause_records: true,
        follow_up_records: true,
      },
    });

    if (!alert) {
      throw new NotFoundException(`Alert ${id} not found.`);
    }

    if (!user.roles.includes('SUPER_ADMIN') && alert.kpi_assignments.organization_id !== user.organizationId) {
      throw new ForbiddenException('Access denied: Alert belongs to another organization.');
    }

    return alert;
  }

  async acknowledge(id: string, user: UserContext) {
    const alert = await this.findOne(id, user);

    if (alert.lifecycle_state !== 'OPEN') {
      throw new ForbiddenException(`Alert cannot be acknowledged from state: ${alert.lifecycle_state}`);
    }

    const updated = await this.prisma.alerts.update({
      where: { id },
      data: {
        lifecycle_state: 'ACKNOWLEDGED',
        acknowledged_by_id: user.id,
        acknowledged_at: new Date(),
      },
    });

    // Record audit event
    await this.prisma.audit_events.create({
      data: {
        organization_id: user.organizationId,
        actor_id: user.id,
        action: 'ALERT_ACKNOWLEDGE',
        resource_type: 'Alert',
        resource_id: id,
        outcome: 'SUCCESS',
      },
    });

    return updated;
  }
}
