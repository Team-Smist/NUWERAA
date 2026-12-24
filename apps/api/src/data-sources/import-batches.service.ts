import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  parseUploadContent,
  validateImportQuality,
  validateUploadDescriptor,
  type ImportQualityContract,
  type ImportQualityResult,
  type ResolvedCustomerActorContext,
  type UploadDescriptor,
} from "@nuweraa/shared";
import { requireSourceManagement } from "./customer-context";

export interface CreateImportBatchInput {
  readonly sourceId: string;
  readonly descriptor: UploadDescriptor;
  readonly content: string;
  readonly qualityContract: ImportQualityContract;
}

export interface ImportBatchRecord {
  readonly id: string;
  readonly sourceId: string;
  readonly fileName: string;
  readonly fileSize: number;
  readonly mimeType: string;
  readonly status: "ACCEPTED" | "REJECTED";
  readonly createdAt: string;
  readonly quality: ImportQualityResult;
}

export interface ImportBatchResponse {
  readonly id: string;
  readonly sourceId: string;
  readonly fileName: string;
  readonly fileSize: number;
  readonly mimeType: string;
  readonly status: string;
  readonly createdAt: string;
  readonly quality: ImportQualityResult;
}

export interface ImportBatchQualityResponse {
  readonly id: string;
  readonly fileName: string;
  readonly status: string;
  readonly totalRows: number;
  readonly acceptedRows: number;
  readonly rejectedRows: number;
  readonly duplicateKeys: number;
  readonly issues: string[];
}

interface ImportBatchClient {
  importBatch: {
    create: (args: { data: unknown }) => Promise<unknown>;
    findFirst: (args: { where: unknown }) => Promise<unknown>;
  };
}

@Injectable()
export class ImportBatchesService {
  constructor(private readonly prisma: ImportBatchClient) {}

  private toResponse(record: ImportBatchRecord): ImportBatchResponse {
    return {
      id: record.id,
      sourceId: record.sourceId,
      fileName: record.fileName,
      fileSize: record.fileSize,
      mimeType: record.mimeType,
      status: record.status,
      createdAt: record.createdAt,
      quality: record.quality,
    };
  }

  async createImportBatch(
    actor: ResolvedCustomerActorContext,
    input: CreateImportBatchInput,
  ): Promise<ImportBatchResponse> {
    requireSourceManagement(actor);
    const descriptorValidation = validateUploadDescriptor(input.descriptor);
    if (!descriptorValidation.valid) throw new BadRequestException(descriptorValidation.errors.join(" "));
    const parsed = parseUploadContent(input.content);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    const quality = validateImportQuality(parsed.rows, input.qualityContract);
    const status: "ACCEPTED" | "REJECTED" = quality.rejectedRows > 0 ? "REJECTED" : "ACCEPTED";
    const record = await this.prisma.importBatch.create({
      data: {
        id: `import-batch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        sourceId: input.sourceId,
        fileName: input.descriptor.fileName,
        fileSize: input.descriptor.size,
        mimeType: input.descriptor.mimeType,
        status,
        createdAt: new Date().toISOString(),
        quality,
      },
    }) as ImportBatchRecord;
    return this.toResponse(record);
  }

  async getImportBatch(actor: ResolvedCustomerActorContext, id: string): Promise<ImportBatchResponse> {
    const record = await this.prisma.importBatch.findFirst({ where: { id, organizationId: actor.organizationId } });
    if (!record) throw new NotFoundException("Import batch not found.");
    return this.toResponse(record as ImportBatchRecord);
  }

  async getImportBatchQuality(actor: ResolvedCustomerActorContext, id: string): Promise<ImportBatchQualityResponse> {
    const record = await this.getImportBatch(actor, id);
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
