import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, UserContext } from '../common/decorators/current-user.decorator';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly orgService: OrganizationsService) {}

  @Get()
  @ApiOperation({ summary: 'List authorized organizations for the authenticated user' })
  @ApiResponse({ status: 200, description: 'Organization list returned.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async getOrganizations(@CurrentUser() user: UserContext) {
    return this.orgService.findAll(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Retrieve specific organization details with units and teams' })
  @ApiParam({ name: 'id', description: 'Organization UUID' })
  @ApiResponse({ status: 200, description: 'Organization hierarchy returned.' })
  @ApiResponse({ status: 403, description: 'Forbidden: Cross-tenant access denied.' })
  @ApiResponse({ status: 404, description: 'Organization not found.' })
  async getOrganizationById(@Param('id') id: string, @CurrentUser() user: UserContext) {
    return this.orgService.findOne(id, user);
  }
}
