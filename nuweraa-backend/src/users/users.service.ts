import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserContext } from '../common/decorators/current-user.decorator';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userContext: UserContext) {
    const user = await this.prisma.users.findUnique({
      where: { id: userContext.id },
      select: {
        id: true,
        display_name: true,
        email: true,
        account_status: true,
        mfa_status: true,
        created_at: true,
        last_login_at: true,
        organization_id: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User profile not found.');
    }

    const memberships = await this.prisma.team_memberships.findMany({
      where: { member_id: user.id, status: 'ACTIVE' },
    });

    return {
      user,
      roles: userContext.roles,
      roleAssignments: userContext.roleAssignments,
      activeMemberships: memberships,
    };
  }
}
