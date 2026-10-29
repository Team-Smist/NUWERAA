import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { DevLoginDto } from './dto/dev-login.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate with email and Argon2 password' })
  @ApiResponse({ status: 200, description: 'JWT authentication token issued.' })
  @ApiResponse({ status: 401, description: 'Invalid credentials or inactive account.' })
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('dev-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Development-only bootstrap login for canonical demo roles' })
  @ApiResponse({ status: 200, description: 'Development session token issued.' })
  @ApiResponse({ status: 403, description: 'Forbidden in production environment.' })
  async devLogin(@Body() devLoginDto: DevLoginDto) {
    return this.authService.devLogin(devLoginDto);
  }
}
