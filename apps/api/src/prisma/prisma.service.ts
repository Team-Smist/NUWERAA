import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import * as path from 'path';

export interface PrismaModelDelegate<T = any> {
  findUnique(args: any): Promise<T | null>;
  findUniqueOrThrow?(args: any): Promise<T>;
  findFirst(args?: any): Promise<T | null>;
  findFirstOrThrow?(args?: any): Promise<T>;
  findMany(args?: any): Promise<T[]>;
  create(args: any): Promise<T>;
  createMany?(args: any): Promise<{ count: number }>;
  update(args: any): Promise<T>;
  updateMany?(args: any): Promise<{ count: number }>;
  upsert(args: any): Promise<T>;
  delete(args: any): Promise<T>;
  deleteMany?(args?: any): Promise<{ count: number }>;
  count(args?: any): Promise<number>;
  aggregate?(args: any): Promise<any>;
  groupBy?(args: any): Promise<any>;
}

export interface PrismaAppendOnlyDelegate<T = any> {
  findUnique(args: any): Promise<T | null>;
  findUniqueOrThrow?(args: any): Promise<T>;
  findFirst(args?: any): Promise<T | null>;
  findFirstOrThrow?(args?: any): Promise<T>;
  findMany(args?: any): Promise<T[]>;
  create(args: any): Promise<T>;
  createMany?(args: any): Promise<{ count: number }>;
  count(args?: any): Promise<number>;
  aggregate?(args: any): Promise<any>;
  groupBy?(args: any): Promise<any>;
}

const MUTABLE_MODEL_NAMES = [
  // M05 AI & Structure Drafts
  'aIInsight',
  'aIInsightObservation',
  'aIInsightAnomaly',
  'aIInsightAlert',
  'organizationStructureDraft',
  // M03 Plans, Subscriptions & PayHere Billing
  'plan',
  'planVersion',
  'subscription',
  'subscriptionChange',
  'paymentConsent',
  'paymentMethodReference',
  'paymentAttempt',
  'paymentGracePeriod',
  'paymentProviderEvent',
  // M02 Customer Identity, Roles, Invitations, MFA, Sessions & Admin Coverage
  'user',
  'roleAssignment',
  'roleAssignmentScope',
  'customerInvitation',
  'customerInvitationScope',
  'customerMFAFactor',
  'customerMFARecoveryCode',
  'customerAuthSession',
  'adminCoverageAssignment',
  'adminCoverageScope',
  'adminCoveragePermission',
  // M02 Data Sources, Access Grants, Ingestion, Quality & Semantic Mapping
  'dataSource',
  'dataSourceAccessGrant',
  'dataSourceAccessPermission',
  'dataSourceActivationRequest',
  'ingestionRun',
  'dataQualityRule',
  'sourceValidationRun',
  'sourceValidationResult',
  'physicalField',
  'semanticVariable',
  'fieldMapping',
  // M04 Exports
  'exportJob',
  // M03 Deterministic KPI Engine & Anomaly Detection
  'kPIDefinition',
  'kPIDefinitionVersion',
  'kPIFormulaVariable',
  'kPIAssignment',
  'kPITarget',
  'kPIObservation',
  'kPIStatus',
  'kPIBreach',
  'anomalyDetectionResult',
  // M04 Alerts, Escalation, Root Cause, Follow-Up, Activities, Comments, Evidence & Notifications
  'alert',
  'alertEscalation',
  'rootCauseCategory',
  'rootCauseRecord',
  'followUpRecord',
  'teamActivity',
  'comment',
  'evidence',
  'evidenceVersion',
  'notification',
  'notificationDeliveryAttempt',
  // M01 Tenancy, Organizations, Organization Units, Teams & Transfers
  'organization',
  'organizationUnit',
  'team',
  'teamLeaderAssignment',
  'teamMembership',
  'transferRequest',
  // M02 Platform Identity, Roles, Invitations, MFA, Sessions, Support & Recovery
  'platformOperator',
  'platformRoleAssignment',
  'platformRoleAssignmentScope',
  'platformInvitation',
  'platformMFAFactor',
  'platformMFARecoveryCode',
  'platformAuthSession',
  'supportTicket',
  'supportTicketMessage',
  'recoveryCase',
  'recoveryAction',
  // M05 Operational Incidents & M01 Tenant Lifecycle / Deletion Governance
  'operationalIncident',
  'incidentUpdate',
  'tenant',
  'tenantProvisioningAttempt',
  'tenantDeletionRequest',
  'tenantDeletionRetentionCheck',
] as const;

type MutableModelName = (typeof MUTABLE_MODEL_NAMES)[number];

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private client: any = null;
  private isTestFallback = false;
  private connected = false;

  // M05 AI & Structure Drafts
  public aIInsight!: PrismaModelDelegate;
  public aIInsightObservation!: PrismaModelDelegate;
  public aIInsightAnomaly!: PrismaModelDelegate;
  public aIInsightAlert!: PrismaModelDelegate;
  public organizationStructureDraft!: PrismaModelDelegate;

  // M03 Plans, Subscriptions & Billing
  public plan!: PrismaModelDelegate;
  public planVersion!: PrismaModelDelegate;
  public subscription!: PrismaModelDelegate;
  public subscriptionChange!: PrismaModelDelegate;
  public paymentConsent!: PrismaModelDelegate;
  public paymentMethodReference!: PrismaModelDelegate;
  public paymentAttempt!: PrismaModelDelegate;
  public paymentGracePeriod!: PrismaModelDelegate;
  public paymentProviderEvent!: PrismaModelDelegate;

  // M02 Customer AuthN/AuthZ & Coverage
  public user!: PrismaModelDelegate;
  public roleAssignment!: PrismaModelDelegate;
  public roleAssignmentScope!: PrismaModelDelegate;
  public customerInvitation!: PrismaModelDelegate;
  public customerInvitationScope!: PrismaModelDelegate;
  public customerMFAFactor!: PrismaModelDelegate;
  public customerMFARecoveryCode!: PrismaModelDelegate;
  public customerAuthSession!: PrismaModelDelegate;
  public adminCoverageAssignment!: PrismaModelDelegate;
  public adminCoverageScope!: PrismaModelDelegate;
  public adminCoveragePermission!: PrismaModelDelegate;

  // M02 Data Sources, Validation & Semantic Mapping
  public dataSource!: PrismaModelDelegate;
  public dataSourceAccessGrant!: PrismaModelDelegate;
  public dataSourceAccessPermission!: PrismaModelDelegate;
  public dataSourceActivationRequest!: PrismaModelDelegate;
  public ingestionRun!: PrismaModelDelegate;
  public dataQualityRule!: PrismaModelDelegate;
  public sourceValidationRun!: PrismaModelDelegate;
  public sourceValidationResult!: PrismaModelDelegate;
  public physicalField!: PrismaModelDelegate;
  public semanticVariable!: PrismaModelDelegate;
  public fieldMapping!: PrismaModelDelegate;

  // M04 Exports & Append-Only AuditEvent
  public exportJob!: PrismaModelDelegate;
  public auditEvent!: PrismaAppendOnlyDelegate;

  // M03 KPI Engine & M05 Anomaly Cues
  public kPIDefinition!: PrismaModelDelegate;
  public kPIDefinitionVersion!: PrismaModelDelegate;
  public kPIFormulaVariable!: PrismaModelDelegate;
  public kPIAssignment!: PrismaModelDelegate;
  public kPITarget!: PrismaModelDelegate;
  public kPIObservation!: PrismaModelDelegate;
  public kPIStatus!: PrismaModelDelegate;
  public kPIBreach!: PrismaModelDelegate;
  public anomalyDetectionResult!: PrismaModelDelegate;

  // M04 Alerts, Escalation, Root Cause, Follow-Up, Activities & Notifications
  public alert!: PrismaModelDelegate;
  public alertEscalation!: PrismaModelDelegate;
  public rootCauseCategory!: PrismaModelDelegate;
  public rootCauseRecord!: PrismaModelDelegate;
  public followUpRecord!: PrismaModelDelegate;
  public teamActivity!: PrismaModelDelegate;
  public comment!: PrismaModelDelegate;
  public evidence!: PrismaModelDelegate;
  public evidenceVersion!: PrismaModelDelegate;
  public notification!: PrismaModelDelegate;
  public notificationDeliveryAttempt!: PrismaModelDelegate;

  // M01 Organizations, Units, Teams & Transfers
  public organization!: PrismaModelDelegate;
  public organizationUnit!: PrismaModelDelegate;
  public team!: PrismaModelDelegate;
  public teamLeaderAssignment!: PrismaModelDelegate;
  public teamMembership!: PrismaModelDelegate;
  public transferRequest!: PrismaModelDelegate;

  // M02 Platform AuthN/AuthZ, Support & Recovery
  public platformOperator!: PrismaModelDelegate;
  public platformRoleAssignment!: PrismaModelDelegate;
  public platformRoleAssignmentScope!: PrismaModelDelegate;
  public platformInvitation!: PrismaModelDelegate;
  public platformMFAFactor!: PrismaModelDelegate;
  public platformMFARecoveryCode!: PrismaModelDelegate;
  public platformAuthSession!: PrismaModelDelegate;
  public supportTicket!: PrismaModelDelegate;
  public supportTicketMessage!: PrismaModelDelegate;
  public recoveryCase!: PrismaModelDelegate;
  public recoveryAction!: PrismaModelDelegate;

  // M05 Operational Incidents & M01 Tenant Lifecycle
  public operationalIncident!: PrismaModelDelegate;
  public incidentUpdate!: PrismaModelDelegate;
  public tenant!: PrismaModelDelegate;
  public tenantProvisioningAttempt!: PrismaModelDelegate;
  public tenantDeletionRequest!: PrismaModelDelegate;
  public tenantDeletionRetentionCheck!: PrismaModelDelegate;

  constructor() {
    this.initDelegates();
  }

  private isTestEnvironment(): boolean {
    return process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
  }

  /**
   * Resolves the real generated PrismaClient class from generated output paths or @prisma/client.
   */
  protected loadPrismaClientClass(): any {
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

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const prismaPkg = require('@prisma/client');
      if (prismaPkg && prismaPkg.PrismaClient) {
        return prismaPkg.PrismaClient;
      }
    } catch {
      // Fall through
    }

    return null;
  }

  private throwAppendOnlyMutationError(operation: string): never {
    throw new Error(
      `Prohibited: AuditEvent is strictly append-only; "${operation}" is forbidden.`
    );
  }

  private createAppendOnlyWrapper(getSourceClient: () => any): PrismaAppendOnlyDelegate {
    const ensureDelegate = () => {
      const src = getSourceClient();
      if (!src || !src.auditEvent) {
        throw new Error('Fatal: Database delegate for model "auditEvent" is unavailable');
      }
      return src.auditEvent;
    };

    const delegate: any = {
      findUnique: async (args: any) => ensureDelegate().findUnique(args),
      findUniqueOrThrow: async (args: any) =>
        ensureDelegate().findUniqueOrThrow
          ? ensureDelegate().findUniqueOrThrow(args)
          : ensureDelegate().findUnique(args),
      findFirst: async (args?: any) => ensureDelegate().findFirst(args),
      findFirstOrThrow: async (args?: any) =>
        ensureDelegate().findFirstOrThrow
          ? ensureDelegate().findFirstOrThrow(args)
          : ensureDelegate().findFirst(args),
      findMany: async (args?: any) => ensureDelegate().findMany(args),
      create: async (args: any) => ensureDelegate().create(args),
      createMany: async (args: any) =>
        ensureDelegate().createMany
          ? ensureDelegate().createMany(args)
          : { count: Array.isArray(args?.data) ? args.data.length : 0 },
      count: async (args?: any) => ensureDelegate().count(args),
      aggregate: async (args: any) =>
        ensureDelegate().aggregate ? ensureDelegate().aggregate(args) : {},
      groupBy: async (args: any) =>
        ensureDelegate().groupBy ? ensureDelegate().groupBy(args) : [],
      update: async () => this.throwAppendOnlyMutationError('update'),
      updateMany: async () => this.throwAppendOnlyMutationError('updateMany'),
      upsert: async () => this.throwAppendOnlyMutationError('upsert'),
      delete: async () => this.throwAppendOnlyMutationError('delete'),
      deleteMany: async () => this.throwAppendOnlyMutationError('deleteMany'),
    };

    return delegate as PrismaAppendOnlyDelegate;
  }

  /**
   * Minimal unit-test-only constructor wrapper used exclusively when DATABASE_URL or generated
   * Prisma binaries are absent during isolated Jest unit tests.
   */
  private createUnitTestClientWrapper(): any {
    const noopDelegate = () => ({
      findUnique: async () => null,
      findUniqueOrThrow: async () => {
        throw new Error('Record not found');
      },
      findFirst: async () => null,
      findFirstOrThrow: async () => {
        throw new Error('Record not found');
      },
      findMany: async () => [],
      create: async (args: any) => ({ ...args?.data, id: args?.data?.id ?? 'test-id' }),
      createMany: async (args: any) => ({
        count: Array.isArray(args?.data) ? args.data.length : 0,
      }),
      update: async (args: any) => ({ ...args?.data, id: args?.where?.id ?? 'test-id' }),
      updateMany: async () => ({ count: 0 }),
      upsert: async (args: any) => ({ ...args?.create, id: args?.create?.id ?? 'test-id' }),
      delete: async (args: any) => ({ id: args?.where?.id ?? 'test-id' }),
      deleteMany: async () => ({ count: 0 }),
      count: async () => 0,
      aggregate: async () => ({}),
      groupBy: async () => [],
    });

    const wrapper: any = {
      auditEvent: noopDelegate(),
      $connect: async () => {},
      $disconnect: async () => {},
      $queryRaw: async () => [{ '?column?': 1 }],
      $transaction: async (arg: any) =>
        typeof arg === 'function' ? arg(wrapper) : Promise.all(arg),
    };

    for (const modelName of MUTABLE_MODEL_NAMES) {
      wrapper[modelName] = noopDelegate();
    }

    return wrapper;
  }

  private redactCredentials(message: string): string {
    return message.replace(/:\/\/.*@/g, '://***:***@');
  }

  private bindMutableModel(name: MutableModelName): PrismaModelDelegate {
    const ensureDelegate = () => {
      if (!this.client || !this.client[name]) {
        throw new Error(`Fatal: Database delegate for model "${name}" is unavailable`);
      }
      return this.client[name];
    };

    return {
      findUnique: async (args) => ensureDelegate().findUnique(args),
      findUniqueOrThrow: async (args) =>
        ensureDelegate().findUniqueOrThrow
          ? ensureDelegate().findUniqueOrThrow(args)
          : ensureDelegate().findUnique(args),
      findFirst: async (args) => ensureDelegate().findFirst(args),
      findFirstOrThrow: async (args) =>
        ensureDelegate().findFirstOrThrow
          ? ensureDelegate().findFirstOrThrow(args)
          : ensureDelegate().findFirst(args),
      findMany: async (args) => ensureDelegate().findMany(args),
      create: async (args) => ensureDelegate().create(args),
      createMany: async (args) => ensureDelegate().createMany(args),
      update: async (args) => ensureDelegate().update(args),
      updateMany: async (args) => ensureDelegate().updateMany(args),
      upsert: async (args) => ensureDelegate().upsert(args),
      delete: async (args) => ensureDelegate().delete(args),
      deleteMany: async (args) => ensureDelegate().deleteMany(args),
      count: async (args) => ensureDelegate().count(args),
      aggregate: async (args) => ensureDelegate().aggregate(args),
      groupBy: async (args) => ensureDelegate().groupBy(args),
    };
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

    for (const modelName of MUTABLE_MODEL_NAMES) {
      (this as any)[modelName] = this.bindMutableModel(modelName);
    }
    this.auditEvent = this.createAppendOnlyWrapper(() => this.client);
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }

    if (this.isTestFallback && !this.isTestEnvironment()) {
      throw new Error(
        'Fatal: Real PrismaClient is required outside test environment'
      );
    }

    try {
      await this.client.$connect();
      this.connected = true;
      this.logger.log('Prisma connected successfully');
    } catch (err: any) {
      this.connected = false;
      const safeMessage = this.redactCredentials(err?.message ?? String(err));
      this.logger.error(
        `Degraded startup: Prisma database connection failed during onModuleInit (readiness will remain false until database recovers): ${safeMessage}`
      );
    }
  }

  async isDatabaseReady(): Promise<boolean> {
    if (!this.client) {
      this.connected = false;
      return false;
    }

    if (this.isTestFallback && !this.isTestEnvironment()) {
      this.connected = false;
      return false;
    }

    try {
      await this.client.$queryRaw`SELECT 1`;
      this.connected = true;
      return true;
    } catch (err: any) {
      this.connected = false;
      const safeMessage = this.redactCredentials(err?.message ?? String(err));
      this.logger.warn(`Prisma readiness probe failed: ${safeMessage}`);
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  async onModuleDestroy(): Promise<void> {
    this.connected = false;
    if (this.client && typeof this.client.$disconnect === 'function') {
      await this.client.$disconnect();
    }
  }

  async $connect(): Promise<void> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }
    await this.client.$connect();
    this.connected = true;
  }

  async $disconnect(): Promise<void> {
    this.connected = false;
    if (this.client && typeof this.client.$disconnect === 'function') {
      await this.client.$disconnect();
    }
  }

  async $queryRaw<T = unknown>(
    strings: TemplateStringsArray,
    ...values: any[]
  ): Promise<T> {
    if (!this.client || typeof this.client.$queryRaw !== 'function') {
      throw new Error('Fatal: Prisma Client tagged $queryRaw is unavailable');
    }
    return this.client.$queryRaw(strings, ...values);
  }

  async $transaction<T>(
    arg: ((tx: any) => Promise<T>) | any[],
    options?: { readonly maxWait?: number; readonly timeout?: number },
  ): Promise<T> {
    if (!this.client) {
      throw new Error('Fatal: Prisma Client is not initialized');
    }
    if (typeof arg === 'function') {
      const runner = async (rawTx: any) => {
        const guardedTx = Object.create(rawTx);
        Object.defineProperty(guardedTx, 'auditEvent', {
          value: this.createAppendOnlyWrapper(() => rawTx),
          enumerable: true,
          configurable: false,
          writable: false,
        });
        return arg(guardedTx);
      };
      return options
        ? this.client.$transaction(runner, options)
        : this.client.$transaction(runner);
    }
    return this.client.$transaction(arg);
  }
}
