import { Controller, Get, Post, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, UserContext } from '../common/decorators/current-user.decorator';
import { AlertsService } from './alerts.service';

@ApiTags('Alerts & Incidents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alertsService: AlertsService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve operational alerts within authorized scope' })
  @ApiResponse({ status: 200, description: 'List of alerts.' })
  async getAlerts(@CurrentUser() user: UserContext) {
    return this.alertsService.findAll(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Retrieve single alert details with root cause and follow-ups' })
  @ApiParam({ name: 'id', description: 'Alert UUID' })
  @ApiResponse({ status: 200, description: 'Alert details.' })
  @ApiResponse({ status: 404, description: 'Alert not found.' })
  async getAlertById(@Param('id') id: string, @CurrentUser() user: UserContext) {
    return this.alertsService.findOne(id, user);
  }

  @Post(':id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge an open alert' })
  @ApiParam({ name: 'id', description: 'Alert UUID' })
  @ApiResponse({ status: 200, description: 'Alert acknowledged successfully.' })
  async acknowledgeAlert(@Param('id') id: string, @CurrentUser() user: UserContext) {
    return this.alertsService.acknowledge(id, user);
  }
}
