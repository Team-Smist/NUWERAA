import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../../../generated/prisma/client";

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private prisma: PrismaClient | null = null;

  async onModuleInit(): Promise<void> {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      this.logger.warn(
        "DATABASE_URL is not configured. Database readiness will remain unavailable.",
      );
      return;
    }

    const adapter = new PrismaPg({ connectionString });
    this.prisma = new PrismaClient({ adapter });

    try {
      await this.prisma.$connect();
      this.logger.log("Database connection established.");
    } catch {
      this.logger.warn(
        "Database connection unavailable. Readiness checks will fail.",
      );
    }
  }

  async isDatabaseReady(): Promise<boolean> {
    if (!this.prisma) {
      return false;
    }

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  get client(): PrismaClient {
    if (!this.prisma) {
      throw new Error("Database client is not available.");
    }

    return this.prisma;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.prisma) {
      await this.prisma.$disconnect();
      this.logger.log("Database connection closed.");
    }
  }
}
