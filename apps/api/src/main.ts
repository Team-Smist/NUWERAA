import "reflect-metadata";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { config } from "dotenv";
import { AppModule } from "./app.module";

function isMonorepoRoot(dir: string): boolean {
  const packageJsonPath = resolve(dir, "package.json");
  if (!existsSync(packageJsonPath)) {
    return false;
  }
  try {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
      name?: unknown;
      workspaces?: unknown;
    };
    return pkg.name === "nuweraa" && Array.isArray(pkg.workspaces);
  } catch {
    return false;
  }
}

function findMonorepoRoot(startDir: string): string | null {
  let current = resolve(startDir);
  while (true) {
    if (isMonorepoRoot(current)) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

function loadMonorepoEnv(): void {
  const root = findMonorepoRoot(process.cwd()) ?? findMonorepoRoot(__dirname);
  if (!root) {
    return;
  }
  const envPath = resolve(root, ".env");
  if (existsSync(envPath)) {
    config({ path: envPath });
  }
}

loadMonorepoEnv();

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");

  const corsFromEnv = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
    : [];

  const allowedOrigins = Array.from(
    new Set([
      ...corsFromEnv,
      process.env.CUSTOMER_WEB_ORIGIN ?? "http://127.0.0.1:5173",
      process.env.CONTROL_WEB_ORIGIN ?? "http://127.0.0.1:5174",
    ])
  );

  app.enableCors({ origin: allowedOrigins, credentials: true });
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3000);
  const host = process.env.API_HOST ?? "0.0.0.0";
  await app.listen(port, host);
}

void bootstrap();