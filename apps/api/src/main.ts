import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

function findProjectRoot(startDirectory: string): string {
  let directory = startDirectory;

  while (true) {
    const packageJsonPath = resolve(directory, "package.json");
    if (existsSync(packageJsonPath)) {
      try {
        const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
        if (
          packageJson.name === "nuweraa" &&
          packageJson.private === true &&
          Array.isArray(packageJson.workspaces)
        ) {
          return directory;
        }
      } catch {
        // Ignore unrelated or malformed package manifests while walking upward.
      }
    }

    const parent = dirname(directory);
    if (parent === directory) {
      throw new Error("Unable to locate the NUWERAA monorepo root.");
    }
    directory = parent;
  }
}

// Resolve the monorepo root rather than relying on the shell's current directory.
// Existing process environment values take precedence over values in the root .env.
const projectRoot = findProjectRoot(process.cwd());
config({ path: resolve(projectRoot, ".env") });

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");

  const allowedOrigins = [
    process.env.CUSTOMER_WEB_ORIGIN ?? "http://127.0.0.1:5173",
    process.env.CONTROL_WEB_ORIGIN ?? "http://127.0.0.1:5174",
  ];

  app.enableCors({ origin: allowedOrigins, credentials: true });
  app.enableShutdownHooks();

  await app.listen(
    Number(process.env.API_PORT ?? 3000),
    process.env.API_HOST ?? "127.0.0.1",
  );
}

void bootstrap();
