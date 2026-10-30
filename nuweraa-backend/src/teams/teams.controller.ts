import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser, UserContext } from '../common/decorators/current-user.decorator';
import { TeamsService } from './teams.service';

@ApiTags('Teams')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve operational teams within authorized scope' })
  @ApiResponse({ status: 200, description: 'List of authorized teams returned.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  async getTeams(@CurrentUser() user: UserContext) {
    return this.teamsService.findAll(user);
  }
}
