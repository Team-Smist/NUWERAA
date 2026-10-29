import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Health check and database connectivity probe' })
  @ApiResponse({ status: 200, description: 'Service and database are operational.' })
  async checkHealth() {
    let dbStatus = 'DOWN';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbStatus = 'UP';
    } catch {
      dbStatus = 'DEGRADED';
    }

    return {
      status: dbStatus === 'UP' ? 'OK' : 'DEGRADED',
      database: dbStatus,
      service: 'nuweraa-backend',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}
