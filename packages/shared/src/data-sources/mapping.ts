export const PHYSICAL_DATA_TYPES = [
  "STRING",
  "NUMBER",
  "BOOLEAN",
  "DATE",
  "TIMESTAMP",
  "JSON",
  "UNKNOWN",
] as const;
export type PhysicalDataType = (typeof PHYSICAL_DATA_TYPES)[number];

export interface PhysicalFieldDescriptor {
  readonly fieldName: string;
  readonly physicalDataType: PhysicalDataType;
  readonly nullable: boolean;
  readonly sampleValues?: readonly unknown[];
  readonly namespaceName?: string;
  readonly tableName?: string;
}

export const SEMANTIC_DATA_TYPES = [
  "INTEGER",
  "DECIMAL",
  "STRING",
  "BOOLEAN",
  "TIMESTAMP",
] as const;
export type SemanticDataType = (typeof SEMANTIC_DATA_TYPES)[number];

export interface SemanticVariableDescriptor {
  readonly code: string;
  readonly name: string;
  readonly dataType: SemanticDataType;
  readonly description?: string;
  readonly unit?: string;
}

export interface FieldMappingTransformation {
  readonly trim?: boolean;
  readonly uppercase?: boolean;
  readonly lowercase?: boolean;
  readonly multiplier?: number;
  readonly defaultValue?: unknown;
  readonly dateFormat?: string;
}

export interface FieldMappingDefinition {
  readonly physicalFieldName: string;
  readonly semanticVariableCode: string;
  readonly transformation?: FieldMappingTransformation;
}
