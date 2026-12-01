export const PHYSICAL_DATA_TYPES = ["STRING", "NUMBER", "BOOLEAN", "DATE", "TIMESTAMP", "JSON", "UNKNOWN"] as const;
export type PhysicalDataType = (typeof PHYSICAL_DATA_TYPES)[number];
export interface PhysicalFieldDescriptor {
  readonly fieldName: string;
  readonly physicalDataType: PhysicalDataType;
  readonly nullable: boolean;
  readonly sampleValues?: readonly unknown[];
  readonly namespaceName?: string;
  readonly tableName?: string;
}
export const SEMANTIC_DATA_TYPES = ["INTEGER", "DECIMAL", "STRING", "BOOLEAN", "TIMESTAMP"] as const;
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
}
export interface FieldMappingDefinition {
  readonly physicalFieldName: string;
  readonly semanticVariableCode: string;
  readonly transformation?: FieldMappingTransformation;
}
export interface MappingValidationResult { readonly valid: boolean; readonly errors: readonly string[]; }

const TYPE_COMPATIBILITY: Readonly<Record<PhysicalDataType, readonly SemanticDataType[]>> = {
  NUMBER: ["INTEGER", "DECIMAL"],
  STRING: ["STRING"],
  BOOLEAN: ["BOOLEAN"],
  DATE: ["TIMESTAMP"],
  TIMESTAMP: ["TIMESTAMP"],
  JSON: [],
  UNKNOWN: [],
};
const nonBlank = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/** Validates deterministic one-to-one mappings; arbitrary scripts and duplicate targets are rejected. */
export function validateFieldMappings(
  fields: readonly PhysicalFieldDescriptor[],
  variables: readonly SemanticVariableDescriptor[],
  mappings: readonly FieldMappingDefinition[],
  requiredCodes: readonly string[] = [],
): MappingValidationResult {
  const errors: string[] = [];
  const fieldByName = new Map<string, PhysicalFieldDescriptor>();
  const variableByCode = new Map<string, SemanticVariableDescriptor>();
  for (const field of fields) {
    if (!nonBlank(field.fieldName)) errors.push("Physical field names must be non-empty.");
    else if (fieldByName.has(field.fieldName)) errors.push(`Duplicate physical field ${field.fieldName}.`);
    else fieldByName.set(field.fieldName, field);
  }
  for (const variable of variables) {
    if (!nonBlank(variable.code)) errors.push("Semantic variable codes must be non-empty.");
    else if (variableByCode.has(variable.code)) errors.push(`Duplicate semantic variable ${variable.code}.`);
    else variableByCode.set(variable.code, variable);
  }

  const mappedFields = new Set<string>();
  const mappedVariables = new Set<string>();
  for (const mapping of mappings) {
    if (!nonBlank(mapping.physicalFieldName) || !nonBlank(mapping.semanticVariableCode)) {
      errors.push("Each mapping requires a physical field name and semantic variable code.");
      continue;
    }
    const field = fieldByName.get(mapping.physicalFieldName);
    const variable = variableByCode.get(mapping.semanticVariableCode);
    if (!field) errors.push(`Physical field ${mapping.physicalFieldName} does not exist.`);
    if (!variable) errors.push(`Semantic variable ${mapping.semanticVariableCode} does not exist.`);
    if (mappedFields.has(mapping.physicalFieldName)) errors.push(`Physical field ${mapping.physicalFieldName} is mapped more than once.`);
    if (mappedVariables.has(mapping.semanticVariableCode)) errors.push(`Semantic variable ${mapping.semanticVariableCode} is mapped more than once.`);
    mappedFields.add(mapping.physicalFieldName);
    mappedVariables.add(mapping.semanticVariableCode);
    if (field && variable && !TYPE_COMPATIBILITY[field.physicalDataType]?.includes(variable.dataType)) {
      errors.push(`Incompatible mapping ${field.fieldName} -> ${variable.code}.`);
    }
    const transformation = mapping.transformation;
    if (transformation) {
      if (transformation.multiplier !== undefined && !Number.isFinite(transformation.multiplier)) {
        errors.push(`Invalid multiplier for ${mapping.semanticVariableCode}.`);
      }
      if (transformation.uppercase === true && transformation.lowercase === true) {
        errors.push(`Conflicting case transformations for ${mapping.semanticVariableCode}.`);
      }
      for (const flag of [transformation.trim, transformation.uppercase, transformation.lowercase]) {
        if (flag !== undefined && typeof flag !== "boolean") errors.push(`Invalid transformation flag for ${mapping.semanticVariableCode}.`);
      }
    }
  }

  const seenRequired = new Set<string>();
  for (const code of requiredCodes) {
    if (!nonBlank(code)) errors.push("Required semantic variable codes must be non-empty.");
    if (seenRequired.has(code)) errors.push(`Duplicate required semantic variable ${code}.`);
    seenRequired.add(code);
    if (!variableByCode.has(code)) errors.push(`Required semantic variable ${code} does not exist.`);
    else if (!mappedVariables.has(code)) errors.push(`Required semantic variable ${code} is not mapped.`);
  }
  return { valid: errors.length === 0, errors };
}

/** Applies only the allow-listed deterministic transformations. */
export function applyFieldMapping(value: unknown, transformation: FieldMappingTransformation = {}): unknown {
  let result = value ?? transformation.defaultValue;
  if (result === undefined || result === null) return result;
  if (typeof result === "number" && !Number.isFinite(result)) throw new Error("Mapping input must be finite.");
  if (typeof result === "string") {
    let text = result;
    if (transformation.trim) text = text.trim();
    if (transformation.uppercase) text = text.toUpperCase();
    if (transformation.lowercase) text = text.toLowerCase();
    result = text;
  }
  if (transformation.multiplier !== undefined) {
    if (!Number.isFinite(transformation.multiplier)) throw new Error("Mapping multiplier must be finite.");
    if (typeof result === "string" && result.trim() === "") throw new Error("Mapping multiplier requires a finite numeric value.");
    const numeric = typeof result === "number" ? result : Number(result);
    const transformed = numeric * transformation.multiplier;
    if (!Number.isFinite(numeric) || !Number.isFinite(transformed)) throw new Error("Mapping multiplier requires a finite numeric value and result.");
    result = transformed;
  }
  return result;
}
