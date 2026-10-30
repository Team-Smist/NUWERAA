import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: UserContext) {
    const orgId = user.organizationId;
    return this.prisma.audit_events.findMany({
      where: user.roles.includes('SUPER_ADMIN') ? {} : { organization_id: orgId },
      orderBy: { occurred_at: 'desc' },
      take: 50,
    });
  }
}
