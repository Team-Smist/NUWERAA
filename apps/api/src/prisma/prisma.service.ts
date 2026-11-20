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
    try {
      // Attempt dynamic loading of generated PrismaClient when available
      const clientPath = path.resolve(process.cwd(), 'generated/prisma/client.ts');
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { PrismaClient } = require(clientPath);
      this.client = new PrismaClient();
    } catch {
      this.client = null;
    }

    const bindModel = (name: string): PrismaModelDelegate => ({
      findUnique: (args) => (this.client ? this.client[name].findUnique(args) : Promise.resolve(null)),
      findFirst: (args) => (this.client ? this.client[name].findFirst(args) : Promise.resolve(null)),
      findMany: (args) => (this.client ? this.client[name].findMany(args) : Promise.resolve([])),
      create: (args) => (this.client ? this.client[name].create(args) : Promise.resolve(args.data)),
      update: (args) => (this.client ? this.client[name].update(args) : Promise.resolve(args.data)),
      upsert: (args) => (this.client ? this.client[name].upsert(args) : Promise.resolve(args.create)),
    });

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
    if (this.client && process.env.DATABASE_URL) {
      try {
        await this.client.$connect();
        this.logger.log('Prisma connected successfully');
      } catch (err: any) {
        this.logger.warn(`Prisma connection deferred or failed: ${err.message}`);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
    }
  }

  async $connect(): Promise<void> {
    if (this.client) {
      await this.client.$connect();
    }
  }

  async $disconnect(): Promise<void> {
    if (this.client) {
      await this.client.$disconnect();
    }
  }
}
