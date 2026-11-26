import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "../../.env") });
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");
  const allowedOrigins = [
    process.env.CUSTOMER_WEB_ORIGIN ?? "http://127.0.0.1:5173",
    process.env.CONTROL_WEB_ORIGIN ?? "http://127.0.0.1:5174",
  ];
  app.enableCors({ origin: allowedOrigins, credentials: true });
  app.enableShutdownHooks();
  await app.listen(Number(process.env.API_PORT ?? 3000), process.env.API_HOST ?? "127.0.0.1");
}

void bootstrap();
