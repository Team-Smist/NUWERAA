import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { UserContext } from '../../common/decorators/current-user.decorator';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET || 'fallback-dev-secret';
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: { sub: string; email: string; orgId: string }): Promise<UserContext> {
    const user = await this.prisma.users.findUnique({
      where: { id: payload.sub },
    });

    if (!user || user.account_status !== 'ACTIVE') {
      throw new UnauthorizedException('User account is invalid or inactive.');
    }

    const assignments = await this.prisma.role_assignments.findMany({
      where: {
        user_id: user.id,
        status: 'ACTIVE',
      },
    });

    const roleIds = assignments.map((a: any) => a.role_id);
    const rolesList = await this.prisma.roles.findMany({
      where: { id: { in: roleIds } },
    });

    const roleMap = new Map(rolesList.map((r: any) => [r.id, r.name]));
    const roleNames = Array.from(new Set(assignments.map((a: any) => roleMap.get(a.role_id)).filter(Boolean))) as string[];

    return {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      organizationId: user.organization_id,
      roles: roleNames,
      roleAssignments: assignments.map((a: any) => ({
        id: a.id,
        roleName: roleMap.get(a.role_id) || 'UNKNOWN',
        scopeType: a.scope_type as any,
        organizationScopeId: a.organization_scope_id || undefined,
        unitScopeId: a.unit_scope_id || undefined,
        teamScopeId: a.team_scope_id || undefined,
      })),
    };
  }
}
