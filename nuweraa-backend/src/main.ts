import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Global API route prefix
  app.setGlobalPrefix('api');

  // CORS enabled for local frontend clients
  app.enableCors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global DTO input validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // OpenAPI / Swagger Documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('NUWERAA Platform API')
    .setDescription(
      'AI-Enabled Unified Multi-Source KPI Dashboard Platform — Backend REST API.\n' +
      'Provides role-based and scope-based access to Organizations, Teams, Data Sources, KPIs, Alerts, and Audit Logs.',
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Enter your JWT authentication token (e.g. from /api/auth/dev-login or /api/auth/login)',
        in: 'header',
      },
      'bearer',
    )
    .addTag('Health', 'System and database health probes')
    .addTag('Authentication', 'JWT authentication and developer bootstrap')
    .addTag('Users', 'User profiles and memberships')
    .addTag('Organizations', 'Tenant organizations and unit hierarchies')
    .addTag('Teams', 'Operational teams and assignments')
    .addTag('Roles & Permissions', 'Canonical role matrix')
    .addTag('Data Sources & Ingestion', 'Configured data sources and validation rules')
    .addTag('KPIs & Metrics', 'KPI definitions, targets, observations, and dashboard view')
    .addTag('Alerts & Incidents', 'Operational alerts, breaches, and acknowledgement lifecycle')
    .addTag('Audit Logs', 'Organization-level audit records')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`================================================================`);
  logger.log(`NUWERAA Backend is running at: http://localhost:${port}/api`);
  logger.log(`Swagger OpenAPI Documentation: http://localhost:${port}/api/docs`);
  logger.log(`================================================================`);
}

bootstrap();
