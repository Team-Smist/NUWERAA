export const PHYSICAL_DATA_TYPES = ["STRING", "NUMBER", "BOOLEAN", "DATE", "TIMESTAMP", "JSON", "UNKNOWN"] as const;
export type PhysicalDataType = (typeof PHYSICAL_DATA_TYPES)[number];
export interface PhysicalFieldDescriptor {
  readonly fieldName: string; readonly physicalDataType: PhysicalDataType; readonly nullable: boolean;
  readonly sampleValues?: readonly unknown[]; readonly namespaceName?: string; readonly tableName?: string;
}
export const SEMANTIC_DATA_TYPES = ["INTEGER", "DECIMAL", "STRING", "BOOLEAN", "TIMESTAMP"] as const;
export type SemanticDataType = (typeof SEMANTIC_DATA_TYPES)[number];
export interface SemanticVariableDescriptor {
  readonly code: string; readonly name: string; readonly dataType: SemanticDataType;
  readonly description?: string; readonly unit?: string;
}
export interface FieldMappingTransformation {
  readonly trim?: boolean; readonly uppercase?: boolean; readonly lowercase?: boolean;
  readonly multiplier?: number; readonly defaultValue?: unknown; readonly dateFormat?: string;
}
export interface FieldMappingDefinition {
  readonly physicalFieldName: string; readonly semanticVariableCode: string;
  readonly transformation?: FieldMappingTransformation;
}
export interface MappingValidationResult { readonly valid: boolean; readonly errors: readonly string[]; }
const compatible = (physical: PhysicalDataType, semantic: SemanticDataType): boolean => {
  const allowed: Partial<Record<PhysicalDataType, readonly SemanticDataType[]>> = {
    NUMBER: ["INTEGER", "DECIMAL"], STRING: ["STRING"], BOOLEAN: ["BOOLEAN"],
    DATE: ["TIMESTAMP"], TIMESTAMP: ["TIMESTAMP"],
  };
  return allowed[physical]?.includes(semantic) === true;
};
/** Validates a one-to-one physical-to-semantic mapping; transformations are allow-listed. */
export function validateFieldMappings(
  fields: readonly PhysicalFieldDescriptor[], variables: readonly SemanticVariableDescriptor[],
  mappings: readonly FieldMappingDefinition[], requiredCodes: readonly string[] = [],
): MappingValidationResult {
  const errors: string[] = [];
  const fieldByName = new Map<string, PhysicalFieldDescriptor>();
  const variableByCode = new Map<string, SemanticVariableDescriptor>();
  for (const field of fields) {
    if (!field.fieldName?.trim() || fieldByName.has(field.fieldName)) errors.push(`Duplicate or empty physical field ${field.fieldName}.`);
    else fieldByName.set(field.fieldName, field);
  }
  for (const variable of variables) {
    if (!variable.code?.trim() || variableByCode.has(variable.code)) errors.push(`Duplicate or empty semantic variable ${variable.code}.`);
    else variableByCode.set(variable.code, variable);
  }
  const mappedPhysical = new Set<string>();
  const mappedSemantic = new Set<string>();
  for (const mapping of mappings) {
    const fieldName = mapping.physicalFieldName;
    const variableCode = mapping.semanticVariableCode;
    if (mappedPhysical.has(fieldName)) errors.push(`Physical field ${fieldName} is mapped more than once.`);
    if (mappedSemantic.has(variableCode)) errors.push(`Duplicate mapping: semantic variable ${variableCode} is mapped more than once.`);
    const field = fieldByName.get(fieldName);
    const variable = variableByCode.get(variableCode);
    if (!field) errors.push(`Physical field ${fieldName} does not exist.`);
    if (!variable) errors.push(`Semantic variable ${variableCode} does not exist.`);
    if (field && variable && !compatible(field.physicalDataType, variable.dataType)) errors.push(`Incompatible mapping ${fieldName} -> ${variableCode}.`);
    const transform = mapping.transformation;
    if (transform) {
      if (transform.multiplier !== undefined && !Number.isFinite(transform.multiplier)) errors.push(`Invalid multiplier for ${variableCode}.`);
      if (transform.multiplier !== undefined && variable &&
          variable.dataType !== "INTEGER" && variable.dataType !== "DECIMAL") {
        errors.push(`Multiplier transformation requires a numeric semantic target for ${variableCode}.`);
      }
      if (transform.uppercase && transform.lowercase) errors.push(`Conflicting case transformations for ${variableCode}.`);
      if (transform.dateFormat !== undefined) errors.push(`dateFormat transformation is not supported by the shared mapping executor for ${variableCode}.`);
    }
    mappedPhysical.add(fieldName);
    mappedSemantic.add(variableCode);
  }
  for (const code of requiredCodes) if (!mappedSemantic.has(code)) errors.push(`Required semantic variable ${code} is not mapped.`);
  return { valid: errors.length === 0, errors };
}
export function applyFieldMapping(value: unknown, transformation: FieldMappingTransformation = {}): unknown {
  if (transformation.dateFormat !== undefined) throw new Error("dateFormat transformation is not supported by the shared mapping executor.");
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
    if (!Number.isFinite(transformation.multiplier)) throw new Error("Mapping multiplier must be a finite number.");
    const number = Number(result);
    if (!Number.isFinite(number)) throw new Error("Mapping multiplier requires a finite numeric value.");
    const output = number * transformation.multiplier;
    if (!Number.isFinite(output)) throw new Error("Mapping multiplier produced a non-finite value.");
    result = output;
  }
  return result;
}
