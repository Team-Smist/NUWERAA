import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class DataSourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user: UserContext) {
    const orgId = user.organizationId;
    return this.prisma.data_sources.findMany({
      where: user.roles.includes('SUPER_ADMIN') ? {} : { organization_id: orgId },
      include: {
        data_quality_rules: true,
        source_validation_runs: {
          take: 3,
          orderBy: { started_at: 'desc' },
        },
      },
      orderBy: { created_at: 'desc' },
    });
  }
}
