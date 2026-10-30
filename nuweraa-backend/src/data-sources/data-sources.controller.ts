import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, UserContext } from '../common/decorators/current-user.decorator';
import { DataSourcesService } from './data-sources.service';

@ApiTags('Data Sources & Ingestion')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('data-sources')
export class DataSourcesController {
  constructor(private readonly dataSourcesService: DataSourcesService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve configured organization data sources and validation rules' })
  @ApiResponse({ status: 200, description: 'List of data sources.' })
  async getDataSources(@CurrentUser() user: UserContext) {
    return this.dataSourcesService.findAll(user);
  }
}
