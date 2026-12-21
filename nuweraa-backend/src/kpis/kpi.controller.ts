import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, UserContext } from '../common/decorators/current-user.decorator';
import { KpiService } from './kpi.service';

@ApiTags('KPIs & Metrics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('kpis')
export class KpiController {
  constructor(private readonly kpiService: KpiService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve authorized KPI definitions' })
  @ApiResponse({ status: 200, description: 'List of KPI definitions.' })
  async getKpis(@CurrentUser() user: UserContext) {
    return this.kpiService.findAllDefinitions(user);
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Retrieve live role-scoped KPI dashboard view (v_kpi_dashboard)' })
  @ApiResponse({ status: 200, description: 'Dashboard rows scoped to user context.' })
  async getDashboard(@CurrentUser() user: UserContext) {
    return this.kpiService.getDashboardKpis(user);
  }

  @Get('assignments')
  @ApiOperation({ summary: 'Retrieve KPI assignment targets and configurations' })
  @ApiResponse({ status: 200, description: 'List of assignments.' })
  async getAssignments(@CurrentUser() user: UserContext) {
    return this.kpiService.getAssignments(user);
  }

  @Get('observations')
  @ApiOperation({ summary: 'Retrieve computed KPI observations and statuses' })
  @ApiResponse({ status: 200, description: 'List of observations with breach indicators.' })
  async getObservations(@CurrentUser() user: UserContext) {
    return this.kpiService.getObservations(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Retrieve detailed single KPI definition' })
  @ApiParam({ name: 'id', description: 'KPI Definition UUID' })
  @ApiResponse({ status: 200, description: 'KPI details.' })
  @ApiResponse({ status: 404, description: 'KPI not found.' })
  async getKpiById(@Param('id') id: string, @CurrentUser() user: UserContext) {
    return this.kpiService.findOneDefinition(id, user);
  }
}
