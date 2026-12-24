import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  parseUploadContent,
  validateImportQuality,
  validateUploadDescriptor,
  type ImportQualityContract,
  type ImportQualityResult,
  type ResolvedCustomerActorContext,
  type UploadDescriptor,
} from "@nuweraa/shared";
import { AuthAuditService } from "../auth/auth-audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { getActorScopeIds, requireSourceManagement } from "./customer-context";

export interface CreateImportBatchInput {
  readonly descriptor: UploadDescriptor;
  readonly content: string;
  readonly qualityContract?: ImportQualityContract;
}

export interface ImportBatchResponse {
  readonly id: string;
  readonly sourceId: string;
  readonly fileName: string;
  readonly fileSize: number;
  readonly mimeType: string;
  readonly status: "ACCEPTED" | "REJECTED";
  readonly createdAt: string;
  readonly quality: ImportQualityResult;
}

export interface ImportBatchQualityResponse {
  readonly id: string;
  readonly fileName: string;
  readonly status: "ACCEPTED" | "REJECTED";
  readonly totalRows: number;
  readonly acceptedRows: number;
  readonly rejectedRows: number;
  readonly duplicateKeys: number;
  readonly issues: string[];
}

interface IngestionRunRow {
  readonly id: string;
  readonly dataSourceId: string;
  readonly status: string;
  readonly recordsRead: bigint | number;
  readonly recordsAccepted: bigint | number;
  readonly recordsRejected: bigint | number;
  readonly failureCode: string | null;
  readonly startedAt: Date | string;
}

@Injectable()
export class ImportBatchesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuthAuditService,
  ) {}

  private buildScopeFilters(actor: ResolvedCustomerActorContext): Record<string, unknown>[] {
    const { organizationUnitIds, teamIds } = getActorScopeIds(actor);
    const scopeFilters: Record<string, unknown>[] = [];
    for (const organizationUnitId of organizationUnitIds) scopeFilters.push({ organizationUnitId });
    for (const teamId of teamIds) scopeFilters.push({ teamId });
    if (scopeFilters.length === 0) {
      throw new ForbiddenException("A resolved OrganizationUnit or Team scope is required.");
    }
    return scopeFilters;
  }

  private async requireSourceRecord(
    actor: ResolvedCustomerActorContext,
    sourceId: string,
  ): Promise<{ id: string }> {
    const source = await this.prisma.dataSource.findFirst({
      where: { id: sourceId, organizationId: actor.organizationId },
      select: { id: true },
    });
    if (!source) {
      throw new NotFoundException("Data source not found.");
    }
    return source;
  }

  private async requireSourceAccess(
    actor: ResolvedCustomerActorContext,
    sourceId: string,
    permission: "VIEW" | "ADMINISTER",
  ): Promise<void> {
    if (actor.role === "SUPER_ADMIN" && actor.permissionCodes.includes("ADMINISTER")) return;
    if (!actor.permissionCodes.includes(permission)) {
      throw new ForbiddenException(`Missing required permission: ${permission}.`);
    }
    const now = new Date();
    const scopeFilters = this.buildScopeFilters(actor);
    const grant = await this.prisma.dataSourceAccessGrant.findFirst({
      where: {
        dataSourceId: sourceId,
        status: "ACTIVE",
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        AND: [{ OR: scopeFilters }],
        dataSourceAccessPermissionByAccessGrantId: { some: { permissionCode: permission } },
      },
      select: { id: true },
    });
    if (!grant) {
      throw new ForbiddenException("No active DataSourceAccessGrant permits this operation.");
    }
  }

  private normalizeContract(contract: ImportQualityContract | undefined): ImportQualityContract {
    if (!contract || typeof contract !== "object") {
      return { requiredColumns: [] };
    }
    const requiredColumns = Array.isArray(contract.requiredColumns)
      ? contract.requiredColumns.filter((col): col is string => typeof col === "string" && col.trim().length > 0)
      : [];
    const duplicateKeyColumn =
      typeof contract.duplicateKeyColumn === "string" && contract.duplicateKeyColumn.trim().length > 0
        ? contract.duplicateKeyColumn.trim()
        : undefined;
    return duplicateKeyColumn ? { requiredColumns, duplicateKeyColumn } : { requiredColumns };
  }

  private mapRunToResponse(run: IngestionRunRow): ImportBatchResponse {
    const totalRows = Number(run.recordsRead);
    const acceptedRows = Number(run.recordsAccepted);
    const rejectedRows = Number(run.recordsRejected);
    const status: "ACCEPTED" | "REJECTED" =
      run.status === "SUCCEEDED" && rejectedRows === 0 ? "ACCEPTED" : "REJECTED";
    const createdAt =
      run.startedAt instanceof Date ? run.startedAt.toISOString() : String(run.startedAt);
    return {
      id: run.id,
      sourceId: run.dataSourceId,
      fileName: "upload.csv",
      fileSize: 0,
      mimeType: "text/csv",
      status,
      createdAt,
      quality: {
        totalRows,
        acceptedRows,
        rejectedRows,
        duplicateKeys: 0,
        issues: run.failureCode ? [run.failureCode] : [],
      },
    };
  }

  async createImportBatch(
    actor: ResolvedCustomerActorContext,
    sourceId: string,
    input: CreateImportBatchInput,
  ): Promise<ImportBatchResponse> {
    requireSourceManagement(actor);
    await this.requireSourceRecord(actor, sourceId);
    await this.requireSourceAccess(actor, sourceId, "ADMINISTER");

    if (!input || typeof input !== "object" || !input.descriptor || typeof input.content !== "string") {
      throw new BadRequestException("Upload descriptor and CSV content are required.");
    }

    const descriptorValidation = validateUploadDescriptor(input.descriptor);
    if (!descriptorValidation.valid) {
      throw new BadRequestException(descriptorValidation.errors.join(" "));
    }

    const parsed = parseUploadContent(input.content);
    if (!parsed.ok) {
      throw new BadRequestException(parsed.error);
    }

    const qualityContract = this.normalizeContract(input.qualityContract);
    const quality = validateImportQuality(parsed.rows, qualityContract);
    const hasRejected = quality.rejectedRows > 0;
    const status: "ACCEPTED" | "REJECTED" = hasRejected ? "REJECTED" : "ACCEPTED";
    const now = new Date();

    const { ingestionRun, validationRun } = await this.prisma.$transaction(async (tx) => {
      const createdRun = await tx.ingestionRun.create({
        data: {
          dataSourceId: sourceId,
          startedByUserId: actor.actorId,
          runMode: "MANUAL",
          startedAt: now,
          completedAt: now,
          status: hasRejected ? "FAILED" : "SUCCEEDED",
          recordsRead: BigInt(quality.totalRows),
          recordsAccepted: BigInt(quality.acceptedRows),
          recordsRejected: BigInt(quality.rejectedRows),
          failureCode: hasRejected ? "QUALITY_VALIDATION_FAILED" : null,
        },
        select: {
          id: true,
          dataSourceId: true,
          status: true,
          recordsRead: true,
          recordsAccepted: true,
          recordsRejected: true,
          failureCode: true,
          startedAt: true,
        },
      });

      const createdValidation = await tx.sourceValidationRun.create({
        data: {
          dataSourceId: sourceId,
          ingestionRunId: createdRun.id,
          startedAt: now,
          completedAt: now,
          overallStatus: hasRejected ? "FAILED" : "PASSED",
          qualityPolicyVersion: "d-051-v1",
        },
        select: { id: true },
      });

      return { ingestionRun: createdRun, validationRun: createdValidation };
    });

    if (this.audit) {
      await this.audit.record({
        actorDomain: "CUSTOMER",
        actorUserId: actor.actorId,
        tenantId: actor.tenantId,
        organizationId: actor.organizationId,
        action: hasRejected ? "DATA_SOURCE_UPLOAD_REJECTED" : "DATA_SOURCE_UPLOAD_ACCEPTED",
        resourceType: "IngestionRun",
        resourceId: ingestionRun.id,
        outcome: hasRejected ? "FAILED" : "SUCCESS",
        metadata: {
          dataSourceId: sourceId,
          fileName: input.descriptor.fileName,
          fileSize: input.descriptor.size,
          mimeType: input.descriptor.mimeType,
          totalRows: quality.totalRows,
          acceptedRows: quality.acceptedRows,
          rejectedRows: quality.rejectedRows,
          duplicateKeys: quality.duplicateKeys,
          validationRunId: validationRun.id,
          qualityPolicyVersion: "d-051-v1",
        },
      });
    }

    const createdAt =
      ingestionRun.startedAt instanceof Date
        ? ingestionRun.startedAt.toISOString()
        : String(ingestionRun.startedAt);

    return {
      id: ingestionRun.id,
      sourceId,
      fileName: input.descriptor.fileName,
      fileSize: input.descriptor.size,
      mimeType: input.descriptor.mimeType,
      status,
      createdAt,
      quality,
    };
  }

  async listImportBatches(
    actor: ResolvedCustomerActorContext,
    sourceId: string,
  ): Promise<ImportBatchResponse[]> {
    await this.requireSourceRecord(actor, sourceId);
    await this.requireSourceAccess(actor, sourceId, "VIEW");
    const runs = await this.prisma.ingestionRun.findMany({
      where: {
        dataSourceId: sourceId,
        dataSourceByDataSourceId: { organizationId: actor.organizationId },
      },
      select: {
        id: true,
        dataSourceId: true,
        status: true,
        recordsRead: true,
        recordsAccepted: true,
        recordsRejected: true,
        failureCode: true,
        startedAt: true,
      },
      orderBy: { startedAt: "desc" },
      take: 50,
    });
    return runs.map((run) => this.mapRunToResponse(run));
  }

  async getImportBatch(
    actor: ResolvedCustomerActorContext,
    sourceId: string,
    batchId: string,
  ): Promise<ImportBatchResponse> {
    await this.requireSourceRecord(actor, sourceId);
    await this.requireSourceAccess(actor, sourceId, "VIEW");
    const run = await this.prisma.ingestionRun.findFirst({
      where: {
        id: batchId,
        dataSourceId: sourceId,
        dataSourceByDataSourceId: { organizationId: actor.organizationId },
      },
      select: {
        id: true,
        dataSourceId: true,
        status: true,
        recordsRead: true,
        recordsAccepted: true,
        recordsRejected: true,
        failureCode: true,
        startedAt: true,
      },
    });
    if (!run) {
      throw new NotFoundException("Import batch not found.");
    }
    return this.mapRunToResponse(run);
  }

  async getImportBatchQuality(
    actor: ResolvedCustomerActorContext,
    sourceId: string,
    batchId: string,
  ): Promise<ImportBatchQualityResponse> {
    const record = await this.getImportBatch(actor, sourceId, batchId);
    return {
      id: record.id,
      fileName: record.fileName,
      status: record.status,
      totalRows: record.quality.totalRows,
      acceptedRows: record.quality.acceptedRows,
      rejectedRows: record.quality.rejectedRows,
      duplicateKeys: record.quality.duplicateKeys,
      issues: record.quality.issues,
    };
  }
}
