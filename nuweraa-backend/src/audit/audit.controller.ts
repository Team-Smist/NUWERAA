import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, UserContext } from '../common/decorators/current-user.decorator';
import { AuditService } from './audit.service';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles('SUPER_ADMIN', 'ADMIN')
  @ApiOperation({ summary: 'Retrieve system audit events (Admin/Super Admin only)' })
  @ApiResponse({ status: 200, description: 'Audit log entries.' })
  @ApiResponse({ status: 403, description: 'Forbidden: Insufficient privileges.' })
  async getAuditLogs(@CurrentUser() user: UserContext) {
    return this.auditService.findAll(user);
  }
}
