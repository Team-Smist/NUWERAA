import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import * as path from 'path';

export interface PrismaModelDelegate<T = any> {
  findUnique(args: any): Promise<T | null>;
  findFirst(args?: any): Promise<T | null>;
  findMany(args?: any): Promise<T[]>;
  create(args: any): Promise<T>;
  update(args: any): Promise<T>;
  upsert(args: any): Promise<T>;
  delete?(args: any): Promise<T>;
  count?(args?: any): Promise<number>;
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private client: any = null;
  private isTestFallback = false;

  public user!: PrismaModelDelegate;
  public organization!: PrismaModelDelegate;
  public kPIDefinition!: PrismaModelDelegate;
  public kPIDefinitionVersion!: PrismaModelDelegate;
  public kPIFormulaVariable!: PrismaModelDelegate;
  public kPIAssignment!: PrismaModelDelegate;
  public kPITarget!: PrismaModelDelegate;
  public kPIObservation!: PrismaModelDelegate;
  public kPIStatus!: PrismaModelDelegate;
  public kPIBreach!: PrismaModelDelegate;
  public auditEvent!: PrismaModelDelegate;

  constructor() {
    this.initDelegates();
  }

  private isTestEnvironment(): boolean {
    return process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
  }

  /**
   * Resolves the real generated PrismaClient class from @prisma/client or generated output paths.
   */
  protected loadPrismaClientClass(): any {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const prismaPkg = require('@prisma/client');
      if (prismaPkg && prismaPkg.PrismaClient) {
        return prismaPkg.PrismaClient;
      }
    } catch {
      // Continue to generated output paths
    }

    const candidatePaths = [
      path.resolve(process.cwd(), 'generated/prisma/client.js'),
      path.resolve(process.cwd(), 'generated/prisma/client.ts'),
      path.resolve(process.cwd(), 'generated/prisma/client'),
      path.resolve(process.cwd(), '../generated/prisma/client.js'),
      path.resolve(process.cwd(), '../generated/prisma/client.ts'),
      path.resolve(process.cwd(), '../generated/prisma/client'),
      path.resolve(__dirname, '../../../../generated/prisma/client.js'),
      path.resolve(__dirname, '../../../../generated/prisma/client.ts'),
      path.resolve(__dirname, '../../../../generated/prisma/client'),
      path.resolve(__dirname, '../../../generated/prisma/client.js'),
      path.resolve(__dirname, '../../../generated/prisma/client.ts'),
      path.resolve(__dirname, '../../../generated/prisma/client'),
    ];

    for (const clientPath of candidatePaths) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const generatedPkg = require(clientPath);
        if (generatedPkg && generatedPkg.PrismaClient) {
          return generatedPkg.PrismaClient;
        }
      } catch {
        // Continue searching candidates
      }
    }

    return null;
  }

  /**
   * Minimal unit-test-only constructor wrapper used exclusively when @prisma/client binaries
   * are absent on disk during Jest execution so test mocks can hook in cleanly.
   */
  private createUnitTestClientWrapper(): any {
    const noopDelegate = () => ({
      findUnique: async () => null,
      findFirst: async () => null,
      findMany: async () => [],
      create: async (args: any) => ({ ...args?.data, id: args?.data?.id ?? 'test-id' }),
      update: async (args: any) => ({ ...args?.data, id: args?.where?.id ?? 'test-id' }),
      upsert: async (args: any) => ({ ...args?.create, id: args?.create?.id ?? 'test-id' }),
      delete: async (args: any) => ({ id: args?.where?.id ?? 'test-id' }),
      count: async () => 0,
    });

    const wrapper: any = {
      user: noopDelegate(),
      organization: noopDelegate(),
      kPIDefinition: noopDelegate(),
      kPIDefinitionVersion: noopDelegate(),
      kPIFormulaVariable: noopDelegate(),
      kPIAssignment: noopDelegate(),
      kPITarget: noopDelegate(),
      kPIObservation: noopDelegate(),
      kPIStatus: noopDelegate(),
      kPIBreach: noopDelegate(),
      auditEvent: noopDelegate(),
      $connect: async () => {},
      $disconnect: async () => {},
      $transaction: async (arg: any) =>
        typeof arg === 'function' ? arg(wrapper) : Promise.all(arg),
    };

    return wrapper;
  }

  private redactCredentials(message: string): string {
    return message.replace(/:\/\/[^@\s]+@/g, '://***:***@');
  }

  private initDelegates(): void {
    const isTest = this.isTestEnvironment();
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      if (!isTest) {
        throw new Error(
          'Fatal: DATABASE_URL environment variable is required to initialize PrismaService.'
        );
      }
      // In unit test mode without DATABASE_URL, use the unit-test-only wrapper
      this.isTestFallback = true;
      this.client = this.createUnitTestClientWrapper();
    } else {
      const PrismaClientClass = this.loadPrismaClientClass();

      if (!PrismaClientClass) {
        if (!isTest) {
          throw new Error(
            'Fatal: Real PrismaClient could not be loaded. Ensure `prisma generate` has been executed.'
          );
        }
        this.isTestFallback = true;
        this.client = this.createUnitTestClientWrapper();
      } else {
        try {
          let adapter: any;
          try {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const { PrismaPg } = require('@prisma/adapter-pg');
            adapter = new PrismaPg({ connectionString });
          } catch (adapterErr: any) {
            throw new Error(
              `Fatal: Failed to load or initialize @prisma/adapter-pg: ${this.redactCredentials(adapterErr?.message ?? String(adapterErr))}`
            );
          }

          this.client = new PrismaClientClass({ adapter });
        } catch (err: any) {
          throw new Error(
            `Fatal: Real PrismaClient failed to instantiate: ${this.redactCredentials(err?.message ?? String(err))}`
          );
        }
      }
    }

    if (!this.client) {
      throw new Error('Fatal: PrismaClient instance is null after initialization');
    }

    const bindModel = (name: string): PrismaModelDelegate => ({
      findUnique: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].findUnique(args);
      },
      findFirst: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].findFirst(args);
      },
      findMany: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].findMany(args);
      },
      create: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].create(args);
      },
      update: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].update(args);
      },
      upsert: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].upsert(args);
      },
      delete: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].delete(args);
      },
      count: async (args) => {
        if (!this.client || !this.client[name]) {
          throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
        }
        return this.client[name].count(args);
      },
    });

    this.user = bindModel('user');
    this.organization = bindModel('organization');
    this.kPIDefinition = bindModel('kPIDefinition');
    this.kPIDefinitionVersion = bindModel('kPIDefinitionVersion');
    this.kPIFormulaVariable = bindModel('kPIFormulaVariable');
    this.kPIAssignment = bindModel('kPIAssignment');
    this.kPITarget = bindModel('kPITarget');
    this.kPIObservation = bindModel('kPIObservation');
    this.kPIStatus = bindModel('kPIStatus');
    this.kPIBreach = bindModel('kPIBreach');
    this.auditEvent = bindModel('auditEvent');
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }

    if (this.isTestFallback && process.env.NODE_ENV !== 'test') {
      throw new Error(
        'Fatal: Real PrismaClient is required outside test environment'
      );
    }

    if (this.isTestFallback) {
      return;
    }

    try {
      await this.client.$connect();
      this.logger.log('Prisma client initialized; database connectivity will be verified by readiness probes');
    } catch (err: any) {
      // Keep the HTTP process alive. The readiness probe will report the database as
      // unavailable and Prisma can reconnect on a later query after recovery.
      this.logger.error(
        `Prisma initial connection failed: ${this.redactCredentials(err?.message ?? String(err))}`
      );
    }
  }

  /**
   * Performs a real, bounded-by-driver database round trip for readiness checks.
   * The query is a fixed constant and never includes caller-controlled input.
   */
  async isDatabaseReady(): Promise<boolean> {
    if (!this.client || this.isTestFallback) {
      return false;
    }

    try {
      if (typeof this.client.$queryRawUnsafe !== 'function') {
        return false;
      }
      await this.client.$queryRawUnsafe('SELECT 1');
      return true;
    } catch (err: any) {
      this.logger.warn(
        `Prisma readiness probe failed: ${this.redactCredentials(err?.message ?? String(err))}`
      );
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client && typeof this.client.$disconnect === 'function') {
      try {
        await this.client.$disconnect();
      } catch (err: any) {
        this.logger.error(
          `Prisma disconnect failed: ${this.redactCredentials(err?.message ?? String(err))}`
        );
        throw err;
      }
    }
  }

  async $connect(): Promise<void> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }
    await this.client.$connect();
  }

  async $disconnect(): Promise<void> {
    if (this.client && typeof this.client.$disconnect === 'function') {
      await this.client.$disconnect();
    }
  }

  async $transaction<T>(arg: ((tx: any) => Promise<T>) | any[]): Promise<T> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }
    return this.client.$transaction(arg);
  }
}
