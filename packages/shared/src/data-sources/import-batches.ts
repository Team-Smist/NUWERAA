import { parseSimpleCsv, type TabularRow } from "./validator";

export const MAX_IMPORT_FILE_SIZE = 10 * 1024 * 1024; // 10 MiB, aligned with CSV parse bounds
export const ALLOWED_UPLOAD_MIME_TYPES = ["text/csv"] as const;

export interface UploadDescriptor {
  readonly fileName: string;
  readonly size: number;
  readonly mimeType: string;
}

export interface UploadDescriptorValidation {
  readonly valid: boolean;
  readonly errors: string[];
}

export function validateUploadDescriptor(descriptor: UploadDescriptor): UploadDescriptorValidation {
  const errors: string[] = [];
  if (typeof descriptor.fileName !== "string" || descriptor.fileName.trim().length === 0 || descriptor.fileName.length > 255) {
    errors.push("fileName must be a non-empty string of at most 255 characters.");
  } else if (descriptor.fileName.includes("/") || descriptor.fileName.includes("\\") || descriptor.fileName.includes("..")) {
    errors.push("fileName must not contain path separators or traversal segments.");
  }
  if (!Number.isInteger(descriptor.size) || descriptor.size < 0 || descriptor.size > MAX_IMPORT_FILE_SIZE) {
    errors.push(`file size exceeds the maximum limit of ${MAX_IMPORT_FILE_SIZE} bytes.`);
  }
  if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(descriptor.mimeType)) {
    errors.push(`Unsupported upload MIME type: ${descriptor.mimeType}.`);
  }
  return { valid: errors.length === 0, errors };
}

export interface ImportQualityContract {
  readonly requiredColumns: readonly string[];
  readonly duplicateKeyColumn?: string;
}

export interface ImportQualityResult {
  readonly totalRows: number;
  readonly acceptedRows: number;
  readonly rejectedRows: number;
  readonly duplicateKeys: number;
  readonly issues: string[];
}

export function validateImportQuality(rows: TabularRow[], contract: ImportQualityContract): ImportQualityResult {
  const issues: string[] = [];
  const seenKeys = new Set<string>();
  let acceptedRows = 0;
  let rejectedRows = 0;
  let duplicateKeys = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    const missing = contract.requiredColumns.filter((column) => {
      const value = row[column];
      return value === undefined || value === null || value === "";
    });
    if (missing.length > 0) {
      rejectedRows += 1;
      issues.push(`row ${i + 1} is missing required column(s): ${missing.join(", ")}.`);
      continue;
    }
    if (contract.duplicateKeyColumn !== undefined) {
      const key = String(row[contract.duplicateKeyColumn]);
      if (seenKeys.has(key)) {
        rejectedRows += 1;
        duplicateKeys += 1;
        issues.push(`row ${i + 1} duplicates key ${key}.`);
        continue;
      }
      seenKeys.add(key);
    }
    acceptedRows += 1;
  }

  return {
    totalRows: rows.length,
    acceptedRows,
    rejectedRows,
    duplicateKeys,
    issues,
  };
}

export type UploadParseResult =
  | { readonly ok: true; readonly headers: string[]; readonly rows: TabularRow[] }
  | { readonly ok: false; readonly error: string };

export function parseUploadContent(content: string): UploadParseResult {
  try {
    const { headers, rows } = parseSimpleCsv(content);
    return { ok: true, headers, rows };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error ?? "Unknown parse error.") };
  }
}
