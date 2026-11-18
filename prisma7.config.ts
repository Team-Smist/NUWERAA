import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  // Empty fallback lets format/validate/generate load without a local DB.
  // Migration commands require DATABASE_URL to be set in .env or the shell.
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
