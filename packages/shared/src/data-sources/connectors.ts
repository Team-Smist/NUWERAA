import type { PhysicalFieldDescriptor } from "./mapping";

export interface CsvConnectorConfig {
  readonly delimiter: string;
  readonly quoteChar: string;
  readonly hasHeader: boolean;
  readonly encoding: "utf-8" | "ascii" | "latin1";
  readonly skipRows: number;
  readonly dateFormat?: string;
}

export const DEFAULT_CSV_CONFIG: CsvConnectorConfig = {
  delimiter: ",",
  quoteChar: '"',
  hasHeader: true,
  encoding: "utf-8",
  skipRows: 0,
};

export interface ExcelConnectorConfig {
  readonly sheetName?: string;
  readonly sheetIndex: number;
  readonly hasHeader: boolean;
  readonly skipRows: number;
  readonly dateFormat?: string;
}

export const DEFAULT_EXCEL_CONFIG: ExcelConnectorConfig = {
  sheetIndex: 0,
  hasHeader: true,
  skipRows: 0,
};

export interface DatabaseConnectorConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly username: string;
  readonly ssl: boolean;
  readonly query?: string;
  readonly schema?: string;
  readonly table?: string;
}

export interface RestConnectorConfig {
  readonly endpointUrl: string;
  readonly method: "GET" | "POST";
  readonly headers?: Readonly<Record<string, string>>;
  readonly rootJsonPath?: string;
}

/** Discriminated to prevent invalid connector/configuration combinations. */
export type ConnectionTestRequest =
  | { readonly connectorType: "CSV"; readonly config: CsvConnectorConfig; readonly sampleDataPayload?: string }
  | { readonly connectorType: "EXCEL"; readonly config: ExcelConnectorConfig; readonly sampleDataPayload?: string }
  | { readonly connectorType: "POSTGRESQL" | "MYSQL" | "MSSQL"; readonly config: DatabaseConnectorConfig }
  | { readonly connectorType: "REST" | "GOOGLE_SHEETS"; readonly config: RestConnectorConfig };

export interface ConnectionTestResult {
  readonly success: boolean;
  readonly testedAt: string;
  readonly latencyMs: number;
  readonly message: string;
  readonly schemaDiscovered?: readonly PhysicalFieldDescriptor[];
  readonly errorCode?: string;
  readonly sanitizedError?: string;
}
