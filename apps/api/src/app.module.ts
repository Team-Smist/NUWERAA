import { Module } from '@nestjs/common';
import { Controller, Get } from '@nestjs/common';

@Controller('health')
class HealthController {
  @Get()
  health(): { status: string; service: string } {
    return { status: 'ok', service: 'nuweraa-api' };
  }
}

@Module({ controllers: [HealthController] })
export class AppModule {}
