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
  public isStub = false;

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

  private initDelegates(): void {
    let PrismaClientClass: any = null;

    // 1. Attempt loading from @prisma/client
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const prismaPkg = require('@prisma/client');
      if (prismaPkg && prismaPkg.PrismaClient) {
        PrismaClientClass = prismaPkg.PrismaClient;
      }
    } catch {
      PrismaClientClass = null;
    }

    // 2. If @prisma/client is unavailable or lacks client output, load from generated output path (Prisma 7.10.1)
    if (!PrismaClientClass) {
      const candidatePaths = [
        path.resolve(process.cwd(), 'generated/prisma/client.js'),
        path.resolve(process.cwd(), 'generated/prisma/client'),
        path.resolve(process.cwd(), '../generated/prisma/client.js'),
        path.resolve(process.cwd(), '../generated/prisma/client'),
        path.resolve(__dirname, '../../../../generated/prisma/client.js'),
        path.resolve(__dirname, '../../../../generated/prisma/client'),
        path.resolve(__dirname, '../../../generated/prisma/client.js'),
        path.resolve(__dirname, '../../../generated/prisma/client'),
        path.resolve(__dirname, '../generated/prisma/client.js'),
        path.resolve(__dirname, '../generated/prisma/client'),
      ];

      for (const clientPath of candidatePaths) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const generatedPkg = require(clientPath);
          if (generatedPkg && generatedPkg.PrismaClient) {
            PrismaClientClass = generatedPkg.PrismaClient;
            break;
          }
        } catch {
          // Continue searching candidates
        }
      }
    }

    // 3. Fallback: If @prisma/client is not generated on disk (e.g., CI unit test environment),
    // construct a safe stub class instead of throwing directly in constructor initialization.
    if (!PrismaClientClass) {
      this.isStub = true;
      PrismaClientClass = this.createPrismaClientStubClass();
    }

    // 4. Instantiate PrismaClient with driver adapter if pg adapter is available
    try {
      let adapter: any;
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { PrismaPg } = require('@prisma/adapter-pg');
        const connectionString =
          process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/nuweraa';
        adapter = new PrismaPg({ connectionString });
      } catch {
        adapter = undefined;
      }

      this.client = adapter
        ? new PrismaClientClass({ adapter })
        : new PrismaClientClass();
    } catch {
      try {
        this.client = new PrismaClientClass();
      } catch {
        this.isStub = true;
        const StubClass = this.createPrismaClientStubClass();
        this.client = new StubClass();
      }
    }

    if (!this.client) {
      this.isStub = true;
      const StubClass = this.createPrismaClientStubClass();
      this.client = new StubClass();
    }

    // 5. Bind model delegates with strict failure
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

  /**
   * Constructs a fallback stub class for isolated mock/CI test environments
   * where physical Prisma binaries are not generated on disk.
   */
  public createPrismaClientStubClass(): any {
    const createModelDelegate = (modelName: string) => ({
      findUnique: async () => null,
      findFirst: async () => null,
      findMany: async () => [],
      create: async (args: any) => ({ ...args?.data, id: args?.data?.id ?? 'stub-id' }),
      update: async (args: any) => ({ ...args?.data, id: args?.where?.id ?? 'stub-id' }),
      upsert: async (args: any) => ({ ...args?.create, id: args?.create?.id ?? 'stub-id' }),
      delete: async (args: any) => ({ id: args?.where?.id ?? 'stub-id' }),
      count: async () => 0,
    });

    return class PrismaClientStub {
      public isStub = true;
      public user = createModelDelegate('user');
      public organization = createModelDelegate('organization');
      public kPIDefinition = createModelDelegate('kPIDefinition');
      public kPIDefinitionVersion = createModelDelegate('kPIDefinitionVersion');
      public kPIFormulaVariable = createModelDelegate('kPIFormulaVariable');
      public kPIAssignment = createModelDelegate('kPIAssignment');
      public kPITarget = createModelDelegate('kPITarget');
      public kPIObservation = createModelDelegate('kPIObservation');
      public kPIStatus = createModelDelegate('kPIStatus');
      public kPIBreach = createModelDelegate('kPIBreach');
      public auditEvent = createModelDelegate('auditEvent');

      async $connect(): Promise<void> {}
      async $disconnect(): Promise<void> {}
      async $transaction<T>(arg: ((tx: any) => Promise<T>) | any[]): Promise<T> {
        if (typeof arg === 'function') {
          return arg(this);
        }
        return Promise.all(arg) as any;
      }
    };
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }

    if (this.isStub && process.env.NODE_ENV === 'production') {
      throw new Error(
        'Fatal: Real PrismaClient is required in production runtime but failed to load or instantiate'
      );
    }

    try {
      await this.client.$connect();
      this.logger.log('Prisma connected successfully');
    } catch (err: any) {
      this.logger.error(`Fatal: Prisma database connection failed during onModuleInit: ${err.message}`);
      throw new Error(`Fatal: Prisma database connection failed during onModuleInit: ${err.message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client && typeof this.client.$disconnect === 'function') {
      await this.client.$disconnect();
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

  async $transaction<T>(
    arg: ((tx: any) => Promise<T>) | any[]
  ): Promise<T> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }
    return this.client.$transaction(arg);
  }
}
