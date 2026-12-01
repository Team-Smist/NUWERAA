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

export interface MappingValidationResult { readonly valid: boolean; readonly errors: readonly string[]; }
const compatible = (physical: PhysicalDataType, semantic: SemanticDataType) =>
  physical !== "UNKNOWN" && ({ NUMBER: ["INTEGER", "DECIMAL"], STRING: ["STRING"], BOOLEAN: ["BOOLEAN"], DATE: ["TIMESTAMP"], TIMESTAMP: ["TIMESTAMP"] } as Partial<Record<PhysicalDataType, SemanticDataType[]>>)[physical]?.includes(semantic) === true;
/** Validates only deterministic, supported transformations; arbitrary scripts are forbidden. */
export function validateFieldMappings(
  fields: readonly PhysicalFieldDescriptor[],
  variables: readonly SemanticVariableDescriptor[],
  mappings: readonly FieldMappingDefinition[],
  requiredCodes: readonly string[] = []
): MappingValidationResult {
  const errors: string[] = [];
  const fieldByName = new Map(fields.map((f) => [f.fieldName, f]));
  const variableByCode = new Map(variables.map((v) => [v.code, v]));
  const mapped = new Set<string>();
  for (const mapping of mappings) {
    if (mapped.has(mapping.semanticVariableCode)) {
      errors.push(`Duplicate mapping for semantic variable ${mapping.semanticVariableCode}.`);
    }
    const field = fieldByName.get(mapping.physicalFieldName);
    const variable = variableByCode.get(mapping.semanticVariableCode);
    if (!field) errors.push(`Physical field ${mapping.physicalFieldName} does not exist.`);
    if (!variable) errors.push(`Semantic variable ${mapping.semanticVariableCode} does not exist.`);
    if (field && variable && !compatible(field.physicalDataType, variable.dataType)) {
      errors.push(`Incompatible mapping ${field.fieldName} -> ${variable.code}.`);
    }
    const t = mapping.transformation;
    if (t && t.multiplier !== undefined && !Number.isFinite(t.multiplier)) {
      errors.push(`Invalid multiplier for ${mapping.semanticVariableCode}.`);
    }
    if (t && t.dateFormat !== undefined && !t.dateFormat.trim()) {
      errors.push(`Invalid dateFormat for ${mapping.semanticVariableCode}.`);
    }
    if (t && t.uppercase && t.lowercase) {
      errors.push(`Conflicting case transformations for ${mapping.semanticVariableCode}.`);
    }
    mapped.add(mapping.semanticVariableCode);
  }
  for (const code of requiredCodes) {
    if (!mapped.has(code)) errors.push(`Required semantic variable ${code} is not mapped.`);
  }
  return { valid: errors.length === 0, errors };
}

export function applyFieldMapping(value: unknown, transformation: FieldMappingTransformation = {}): unknown {
  let result = value ?? transformation.defaultValue;
  if (result === undefined || result === null) return result;
  if (typeof result === "string") {
    let text = result;
    if (transformation.trim) text = text.trim();
    if (transformation.uppercase) text = text.toUpperCase();
    if (transformation.lowercase) text = text.toLowerCase();
    result = text;
  }
  if (transformation.multiplier !== undefined) {
    if (!Number.isFinite(transformation.multiplier)) {
      throw new Error("Mapping multiplier must be a finite number.");
    }
    const n = Number(result);
    if (!Number.isFinite(n)) throw new Error("Mapping multiplier requires a finite numeric value.");
    const multiplied = n * transformation.multiplier;
    if (!Number.isFinite(multiplied)) throw new Error("Mapping multiplier produced a non-finite value.");
    result = multiplied;
  }
  return result;
}
