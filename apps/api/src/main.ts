import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  const allowedOrigins = [process.env.CUSTOMER_WEB_ORIGIN, process.env.CONTROL_WEB_ORIGIN].filter((x): x is string => Boolean(x));
  app.enableCors({ origin: allowedOrigins });
  await app.listen(Number(process.env.PORT ?? 3000));
}
void bootstrap();
