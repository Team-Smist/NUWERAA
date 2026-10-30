import { Injectable, UnauthorizedException, ForbiddenException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { DevLoginDto } from './dto/dev-login.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Production password login with Argon2id verification.
   */
  async login(loginDto: LoginDto) {
    const user = await this.prisma.users.findUnique({
      where: { email: loginDto.email.toLowerCase().trim() },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.account_status !== 'ACTIVE') {
      throw new UnauthorizedException(`Account status is ${user.account_status}. Access denied.`);
    }

    if (!user.password_hash) {
      throw new UnauthorizedException(
        'Account has no password configured. Use developer bootstrap (POST /api/auth/dev-login) for local demo.',
      );
    }

    const passwordValid = await argon2.verify(user.password_hash, loginDto.password);
    if (!passwordValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    return this.createAuthSession(user);
  }

  /**
   * Local development bootstrap procedure for testing the 4 canonical roles.
   * Allowed ONLY in development mode (NODE_ENV !== 'production').
   */
  async devLogin(devLoginDto: DevLoginDto) {
    const nodeEnv = this.configService.get<string>('NODE_ENV') || process.env.NODE_ENV || 'development';
    if (nodeEnv === 'production') {
      throw new ForbiddenException('Developer bootstrap login is disabled in production.');
    }

    const user = await this.prisma.users.findUnique({
      where: { email: devLoginDto.email.toLowerCase().trim() },
    });

    if (!user) {
      throw new UnauthorizedException(`Demo user with email ${devLoginDto.email} not found.`);
    }

    if (user.account_status !== 'ACTIVE') {
      throw new UnauthorizedException(`Account is not ACTIVE (current: ${user.account_status}).`);
    }

    this.logger.log(`[DEV-AUTH] Authenticated demo account: ${user.email} (${user.display_name})`);
    return this.createAuthSession(user);
  }

  /**
   * Secure bootstrap helper: Set Argon2 password for a demo user (dev only).
   */
  async setDevPassword(email: string, plainPassword: string) {
    const hash = await argon2.hash(plainPassword, { type: argon2.argon2id });
    const updated = await this.prisma.users.update({
      where: { email: email.toLowerCase().trim() },
      data: { password_hash: hash },
    });
    return { email: updated.email, status: 'PASSWORD_UPDATED' };
  }

  private async createAuthSession(user: any) {
    const assignments = await this.prisma.role_assignments.findMany({
      where: { user_id: user.id, status: 'ACTIVE' },
    });

    const roleIds = assignments.map((a: any) => a.role_id);
    const rolesList = await this.prisma.roles.findMany({
      where: { id: { in: roleIds } },
    });

    const roleMap = new Map(rolesList.map((r: any) => [r.id, r.name]));
    const roleNames = Array.from(new Set(assignments.map((a: any) => roleMap.get(a.role_id)).filter(Boolean))) as string[];

    const payload = {
      sub: user.id,
      email: user.email,
      orgId: user.organization_id,
      roles: roleNames,
    };

    const accessToken = this.jwtService.sign(payload);

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        organizationId: user.organization_id,
        roles: roleNames,
        scopes: assignments.map((a: any) => ({
          role: roleMap.get(a.role_id),
          scopeType: a.scope_type,
          unitScopeId: a.unit_scope_id,
          teamScopeId: a.team_scope_id,
        })),
      },
    };
  }
}
