import type { CsvConnectorConfig } from "./connectors";
import { DEFAULT_DATA_QUALITY_POLICY, type CompletenessRuleConfig, type ValidityRuleConfig, type DuplicateRuleConfig, type FreshnessRuleConfig, type RangeRuleConfig, type DataQualityRuleDefinition, type DataQualityDimensionResult, type SourceValidationRunSummary, type DataQualityPolicy } from "./quality";
import type { PhysicalDataType } from "./mapping";
import { DATA_QUALITY_RULE_TYPES } from "./types";
export type TabularRow = Record<string, unknown>;
export class CsvParseError extends Error { constructor(message: string, readonly row: number) { super(message); this.name="CsvParseError"; } }
const fail=(ruleId:string, ruleType:any, ruleName:string, message:string): DataQualityDimensionResult => ({ruleId,ruleType,ruleName,passed:false,checkedCount:0,passedCount:0,failedCount:0,failureRate:100,details:{configurationError:message}});
const nonEmpty=(v:unknown)=>v!==null&&v!==undefined&&String(v).trim()!=="";

/** RFC-4180 parser. It preserves quoted whitespace and embedded CRLF/newlines. */
export function parseSimpleCsv(
  csvContent: string,
  config: Pick<CsvConnectorConfig, "delimiter" | "quoteChar" | "hasHeader" | "skipRows" | "encoding"> = {
    delimiter: ",", quoteChar: '"', hasHeader: true, skipRows: 0, encoding: "utf-8",
  }
): { headers: string[]; rows: TabularRow[] } {
  if (!config.delimiter || config.delimiter.length !== 1 || !config.quoteChar ||
      config.quoteChar.length !== 1 || config.delimiter === config.quoteChar ||
      !Number.isInteger(config.skipRows) || config.skipRows < 0 ||
      !["utf-8", "ascii", "latin1"].includes(config.encoding)) {
    throw new CsvParseError("Invalid CSV connector configuration.", 0);
  }

  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoteClosed = false;
  let atFieldStart = true;
  let physicalRow = 1;

  const pushField = () => {
    record.push(field);
    field = "";
    atFieldStart = true;
    quoteClosed = false;
  };
  const pushRecord = () => {
    pushField();
    records.push(record);
    record = [];
  };

  for (let i = 0; i < csvContent.length; i += 1) {
    const char = csvContent[i];
    if (inQuotes) {
      if (char === config.quoteChar) {
        if (csvContent[i + 1] === config.quoteChar) {
          field += config.quoteChar;
          i += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else {
        field += char;
        if (char === "\n") physicalRow += 1;
        else if (char === "\r" && csvContent[i + 1] !== "\n") physicalRow += 1;
      }
      continue;
    }

    if (quoteClosed && char !== config.delimiter && char !== "\n" && char !== "\r") {
      throw new CsvParseError("Unexpected character after a closing quote.", physicalRow);
    }
    if (char === config.quoteChar) {
      if (!atFieldStart) throw new CsvParseError("Quote is only valid at the start of a field.", physicalRow);
      inQuotes = true;
      atFieldStart = false;
    } else if (char === config.delimiter) {
      pushField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && csvContent[i + 1] === "\n") i += 1;
      pushRecord();
      physicalRow += 1;
    } else {
      field += char;
      atFieldStart = false;
    }
  }

  if (inQuotes) throw new CsvParseError("Unclosed quoted field.", physicalRow);
  if (field.length > 0 || record.length > 0 || quoteClosed) pushRecord();

  const usable = records.slice(config.skipRows);
  if (usable.length === 0) return { headers: [], rows: [] };
  const headers = config.hasHeader ? usable[0] : usable[0].map((_, index) => `col_${index}`);
  if (headers.length === 0 || headers.some((header) => header.trim() === "") ||
      new Set(headers).size !== headers.length) {
    throw new CsvParseError("CSV headers must be unique and non-empty.", config.skipRows + 1);
  }

  const data = config.hasHeader ? usable.slice(1) : usable;
  const firstDataRow = config.skipRows + (config.hasHeader ? 2 : 1);
  const rows = data.map((values, index) => {
    if (values.length !== headers.length) {
      throw new CsvParseError(`Expected ${headers.length} columns but found ${values.length}.`, firstDataRow + index);
    }
    return Object.fromEntries(headers.map((header, column) => [header, values[column]]));
  });
  return { headers, rows };
}
function fieldsExist(rows: TabularRow[], fields: readonly string[]) { return rows.length > 0 && fields.every((field) => Object.prototype.hasOwnProperty.call(rows[0], field)); }
export function evaluateCompleteness(rows:TabularRow[],config:CompletenessRuleConfig,ruleId:string,ruleName:string):DataQualityDimensionResult { if(rows.length===0||!config.requiredFields.length||config.maxNullPercentage<0||config.maxNullPercentage>100||!fieldsExist(rows,config.requiredFields))return fail(ruleId,"COMPLETENESS",ruleName,"Invalid completeness configuration."); const total=rows.length*config.requiredFields.length;let bad=0;const samples:unknown[]=[];rows.forEach((r,rowIndex)=>config.requiredFields.forEach(field=>{if(!nonEmpty(r[field])){bad++;if(samples.length<5)samples.push({rowIndex,field,reason:"Missing required value"});}}));const rate=total?bad/total*100:0;return {ruleId,ruleType:"COMPLETENESS",ruleName,passed:rate<=config.maxNullPercentage,checkedCount:total,passedCount:total-bad,failedCount:bad,failureRate:rate,sampleFailures:samples}; }
function validType(value:unknown,type:PhysicalDataType):boolean { const text=String(value).trim(); if(type==="STRING")return true;if(type==="NUMBER")return text!==""&&Number.isFinite(Number(text));if(type==="BOOLEAN")return ["true","false","1","0"].includes(text.toLowerCase());if(type==="DATE"||type==="TIMESTAMP")return !Number.isNaN(Date.parse(text));if(type==="JSON"){try{JSON.parse(text);return true;}catch{return false;}}return false; }
export function evaluateValidity(rows:TabularRow[],config:ValidityRuleConfig,ruleId:string,ruleName:string):DataQualityDimensionResult { if(rows.length===0||!config.fieldName||!fieldsExist(rows,[config.fieldName])||config.expectedType==="UNKNOWN")return fail(ruleId,"VALIDITY",ruleName,"Missing field or unsupported UNKNOWN type.");let regex:RegExp|undefined;try{regex=config.regexPattern?new RegExp(config.regexPattern):undefined;}catch{return fail(ruleId,"VALIDITY",ruleName,"Invalid regular expression.");}let bad=0;const samples:unknown[]=[];rows.forEach((r,rowIndex)=>{const value=r[config.fieldName];const ok=!nonEmpty(value)|| (validType(value,config.expectedType)&&(!regex||(regex.lastIndex = 0, regex.test(String(value))))&&(!config.allowedValues||config.allowedValues.some((allowed) => String(allowed) === String(value).trim())));if(!ok){bad++;if(samples.length<5)samples.push({rowIndex,field:config.fieldName,value});}});const total=rows.length;return {ruleId,ruleType:"VALIDITY",ruleName,passed:bad===0,checkedCount:total,passedCount:total-bad,failedCount:bad,failureRate:total?bad/total*100:0,sampleFailures:samples}; }
export function evaluateDuplicates(rows:TabularRow[],config:DuplicateRuleConfig,ruleId:string,ruleName:string):DataQualityDimensionResult { if(rows.length===0||!config.keyFields.length||!fieldsExist(rows,config.keyFields)||(config.maxDuplicatePercentage!==undefined&&(config.maxDuplicatePercentage<0||config.maxDuplicatePercentage>100)))return fail(ruleId,"DUPLICATE",ruleName,"Invalid duplicate configuration.");const seen=new Set<string>();let bad=0;const samples:unknown[]=[];rows.forEach((r,rowIndex)=>{const parts=config.keyFields.map((field)=>r[field]);const missing=parts.some((value)=>value===null||value===undefined||String(value).trim()==="");const key=JSON.stringify(parts);if(missing){bad++;if(samples.length<5)samples.push({rowIndex,key,reason:"Missing key component"});}else if(seen.has(key)){if(!config.allowDuplicates){bad++;if(samples.length<5)samples.push({rowIndex,key,reason:"Duplicate composite key"});}}else seen.add(key);});const total=rows.length, rate=total?bad/total*100:0;return {ruleId,ruleType:"DUPLICATE",ruleName,passed:config.allowDuplicates?bad===0:rate<=(config.maxDuplicatePercentage??0),checkedCount:total,passedCount:total-bad,failedCount:bad,failureRate:rate,sampleFailures:samples}; }
export function evaluateFreshness(rows:TabularRow[],config:FreshnessRuleConfig,ruleId:string,ruleName:string):DataQualityDimensionResult { const ref=config.referenceTimestamp?Date.parse(config.referenceTimestamp):Date.now();if(rows.length===0||!config.timestampField||!fieldsExist(rows,[config.timestampField])||!Number.isFinite(config.maxAgeHours)||config.maxAgeHours<0||!Number.isFinite(ref))return fail(ruleId,"FRESHNESS",ruleName,"Invalid freshness configuration.");let bad=0;const samples:unknown[]=[];rows.forEach((r,rowIndex)=>{const value=r[config.timestampField],time=Date.parse(String(value)),age=ref-time; if(!Number.isFinite(time)||age<0||age>config.maxAgeHours*3600000){bad++;if(samples.length<5)samples.push({rowIndex,field:config.timestampField,value,reason:age<0?"Future timestamp":"Invalid or stale timestamp"});}});const total=rows.length;return {ruleId,ruleType:"FRESHNESS",ruleName,passed:bad===0,checkedCount:total,passedCount:total-bad,failedCount:bad,failureRate:total?bad/total*100:0,sampleFailures:samples}; }
export function evaluateRange(rows:TabularRow[],config:RangeRuleConfig,ruleId:string,ruleName:string):DataQualityDimensionResult {if(rows.length===0||!config.numericField||!fieldsExist(rows,[config.numericField])||((config.minValue!==undefined&&!Number.isFinite(config.minValue))||(config.maxValue!==undefined&&!Number.isFinite(config.maxValue))||(config.minValue!==undefined&&config.maxValue!==undefined&&config.minValue>config.maxValue)))return fail(ruleId,"RANGE",ruleName,"Invalid range configuration.");let bad=0;const samples:unknown[]=[];rows.forEach((r,rowIndex)=>{const raw=r[config.numericField],num=raw===null||raw===undefined||(typeof raw==="string"&&raw.trim()==="")?NaN:Number(raw),inclusive=config.inclusive??true;const violates=!Number.isFinite(num)||(config.minValue!==undefined&&(inclusive?num<config.minValue:num<=config.minValue))||(config.maxValue!==undefined&&(inclusive?num>config.maxValue:num>=config.maxValue));if(violates){bad++;if(samples.length<5)samples.push({rowIndex,field:config.numericField,value:raw,reason:Number.isFinite(num)?"Out of range":"Missing or invalid finite number"});}});const total=rows.length;return {ruleId,ruleType:"RANGE",ruleName,passed:bad===0,checkedCount:total,passedCount:total-bad,failedCount:bad,failureRate:total?bad/total*100:0,sampleFailures:samples}; }
function validateRuleConfig(rule: DataQualityRuleDefinition): string[] {
  const errors: string[] = [];
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) {
    return ["Rule must be an object."];
  }
  if (typeof rule.ruleId !== "string" || !rule.ruleId.trim() ||
      typeof rule.ruleName !== "string" || !rule.ruleName.trim()) {
    errors.push("Rule must have non-empty string ruleId and ruleName.");
  }
  if (rule.severity !== "ERROR" && rule.severity !== "WARNING") {
    errors.push(`Rule ${typeof rule.ruleId === "string" && rule.ruleId ? rule.ruleId : "<unknown>"} has invalid severity.`);
  }
  if (!rule.config || typeof rule.config !== "object" || Array.isArray(rule.config)) {
    errors.push(`Rule ${typeof rule.ruleId === "string" && rule.ruleId ? rule.ruleId : "<unknown>"} config must be an object.`);
    return errors;
  }
  switch (rule.ruleType) {
    case "COMPLETENESS": {
      const cfg = rule.config as CompletenessRuleConfig;
      if (!Array.isArray(cfg.requiredFields) || cfg.requiredFields.length === 0 || cfg.requiredFields.some((f) => typeof f !== "string" || !f.trim())) {
        errors.push(`Completeness rule ${rule.ruleId} requires non-empty requiredFields.`);
      }
      if (!Number.isFinite(cfg.maxNullPercentage) || cfg.maxNullPercentage < 0 || cfg.maxNullPercentage > 100) {
        errors.push(`Completeness rule ${rule.ruleId} has invalid maxNullPercentage.`);
      }
      break;
    }
    case "VALIDITY": {
      const cfg = rule.config as ValidityRuleConfig;
      if (typeof cfg.fieldName !== "string" || !cfg.fieldName.trim()) {
        errors.push(`Validity rule ${rule.ruleId} requires a non-empty fieldName.`);
      }
      if (!(["STRING", "NUMBER", "BOOLEAN", "DATE", "TIMESTAMP", "JSON"] as readonly unknown[]).includes(cfg.expectedType)) {
        errors.push(`Validity rule ${rule.ruleId} has an unsupported expectedType.`);
      }
      if (cfg.regexPattern !== undefined) {
        if (typeof cfg.regexPattern !== "string") {
          errors.push(`Validity rule ${rule.ruleId} has a non-string regexPattern.`);
        } else {
          try {
            new RegExp(cfg.regexPattern);
          } catch {
            errors.push(`Validity rule ${rule.ruleId} has malformed regexPattern.`);
          }
        }
      }
      if (cfg.allowedValues !== undefined && (!Array.isArray(cfg.allowedValues) ||
          cfg.allowedValues.some((value) => !["string", "number", "boolean"].includes(typeof value)))) {
        errors.push(`Validity rule ${rule.ruleId} has invalid allowedValues.`);
      }
      break;
    }
    case "DUPLICATE": {
      const cfg = rule.config as DuplicateRuleConfig;
      if (!Array.isArray(cfg.keyFields) || cfg.keyFields.length === 0 || cfg.keyFields.some((f) => typeof f !== "string" || !f.trim())) {
        errors.push(`Duplicate rule ${rule.ruleId} requires non-empty keyFields.`);
      }
      if (typeof cfg.allowDuplicates !== "boolean") {
        errors.push(`Duplicate rule ${rule.ruleId} requires boolean allowDuplicates.`);
      }
      if (cfg.maxDuplicatePercentage !== undefined && (!Number.isFinite(cfg.maxDuplicatePercentage) || cfg.maxDuplicatePercentage < 0 || cfg.maxDuplicatePercentage > 100)) {
        errors.push(`Duplicate rule ${rule.ruleId} has invalid maxDuplicatePercentage.`);
      }
      break;
    }
    case "FRESHNESS": {
      const cfg = rule.config as FreshnessRuleConfig;
      if (typeof cfg.timestampField !== "string" || !cfg.timestampField.trim()) {
        errors.push(`Freshness rule ${rule.ruleId} requires a non-empty timestampField.`);
      }
      if (!Number.isFinite(cfg.maxAgeHours) || cfg.maxAgeHours <= 0) {
        errors.push(`Freshness rule ${rule.ruleId} requires a finite positive maxAgeHours.`);
      }
      if (cfg.referenceTimestamp !== undefined && (typeof cfg.referenceTimestamp !== "string" || !Number.isFinite(Date.parse(cfg.referenceTimestamp)))) {
        errors.push(`Freshness rule ${rule.ruleId} has invalid referenceTimestamp.`);
      }
      break;
    }
    case "RANGE": {
      const cfg = rule.config as RangeRuleConfig;
      if (typeof cfg.numericField !== "string" || !cfg.numericField.trim()) {
        errors.push(`Range rule ${rule.ruleId} requires a non-empty numericField.`);
      }
      if (cfg.minValue === undefined && cfg.maxValue === undefined) {
        errors.push(`Range rule ${rule.ruleId} requires minValue or maxValue.`);
      }
      if (cfg.minValue !== undefined && !Number.isFinite(cfg.minValue)) {
        errors.push(`Range rule ${rule.ruleId} has non-finite minValue.`);
      }
      if (cfg.maxValue !== undefined && !Number.isFinite(cfg.maxValue)) {
        errors.push(`Range rule ${rule.ruleId} has non-finite maxValue.`);
      }
      if (cfg.minValue !== undefined && cfg.maxValue !== undefined && cfg.minValue > cfg.maxValue) {
        errors.push(`Range rule ${rule.ruleId} has minValue > maxValue.`);
      }
      if (cfg.inclusive !== undefined && typeof cfg.inclusive !== "boolean") {
        errors.push(`Range rule ${rule.ruleId} has invalid inclusive flag.`);
      }
      break;
    }
    default:
      errors.push(`Rule ${typeof rule.ruleId === "string" ? rule.ruleId : "<unknown>"} has an unsupported ruleType.`);
  }
  return errors;
}
function configurationErrors(rules: readonly DataQualityRuleDefinition[], policy: DataQualityPolicy) {
  const errors: string[] = [];
  if (
    !Number.isFinite(policy.minimumCompletenessPercentage) ||
    policy.minimumCompletenessPercentage < 0 ||
    policy.minimumCompletenessPercentage > 100 ||
    !Number.isFinite(policy.minimumValidityPercentage) ||
    policy.minimumValidityPercentage < 0 ||
    policy.minimumValidityPercentage > 100
  ) {
    errors.push("Invalid D-046 policy threshold.");
  }
  if (typeof policy.warningBlocksActivation !== "boolean") errors.push("warningBlocksActivation must be boolean.");
  if (!Array.isArray(policy.requiredDimensions) || policy.requiredDimensions.length === 0) {
    errors.push("Policy must specify requiredDimensions.");
  } else {
    if (new Set(policy.requiredDimensions).size !== policy.requiredDimensions.length) errors.push("Policy contains duplicate required dimensions.");
    for (const d of policy.requiredDimensions) {
      if (!(DATA_QUALITY_RULE_TYPES as readonly string[]).includes(d)) errors.push(`Unknown required quality dimension ${d}.`);
      if (!rules.some((r) => r && typeof r === "object" && r.ruleType === d)) {
        errors.push(`Required quality dimension ${d} is not configured.`);
      }
    }
  }
  const seenIds = new Set<string>();
  for (const r of rules) {
    if (!r || typeof r !== "object" || Array.isArray(r)) {
      errors.push("Rule entry must be an object.");
      continue;
    }
    if (typeof r.ruleId === "string" && r.ruleId.trim()) {
      if (seenIds.has(r.ruleId)) errors.push(`Duplicate ruleId ${r.ruleId}.`);
      seenIds.add(r.ruleId);
    }
    errors.push(...validateRuleConfig(r));
  }
  return errors;
}
export function executeValidationSuite(dataSourceId:string,rows:TabularRow[],rules:readonly DataQualityRuleDefinition[],policy:DataQualityPolicy=DEFAULT_DATA_QUALITY_POLICY):SourceValidationRunSummary {
  const startedAt = new Date().toISOString();
  const errors = configurationErrors(rules, policy);
  if (!Array.isArray(rows) || rows.length === 0) errors.push("Dataset contains no data rows.");
  if (errors.length > 0) {
    return {
      dataSourceId,
      startedAt,
      completedAt: new Date().toISOString(),
      overallStatus: "CONFIGURATION_ERROR",
      totalRulesChecked: Array.isArray(rules) ? rules.length : 0,
      passedRulesCount: 0,
      failedRulesCount: 0,
      results: [],
      configurationErrors: errors,
      policy: { ...policy, requiredDimensions: [...policy.requiredDimensions] },
    };
  }
  const results: DataQualityDimensionResult[] = rules.map((r) => {
    let result: DataQualityDimensionResult;
    switch (r.ruleType) {
      case "COMPLETENESS": result = evaluateCompleteness(rows, r.config as CompletenessRuleConfig, r.ruleId, r.ruleName); break;
      case "VALIDITY": result = evaluateValidity(rows, r.config as ValidityRuleConfig, r.ruleId, r.ruleName); break;
      case "DUPLICATE": result = evaluateDuplicates(rows, r.config as DuplicateRuleConfig, r.ruleId, r.ruleName); break;
      case "FRESHNESS": result = evaluateFreshness(rows, r.config as FreshnessRuleConfig, r.ruleId, r.ruleName); break;
      case "RANGE": result = evaluateRange(rows, r.config as RangeRuleConfig, r.ruleId, r.ruleName); break;
      default: throw new Error("Validated data-quality rule type became unsupported.");
    }
    const minimum = r.ruleType === "COMPLETENESS" ? policy.minimumCompletenessPercentage
      : r.ruleType === "VALIDITY" ? policy.minimumValidityPercentage : undefined;
    const withSeverity = { ...result, severity: r.severity };
    if (minimum === undefined) return withSeverity;
    const meetsMinimum = result.checkedCount > 0 &&
      result.passedCount / result.checkedCount * 100 >= minimum;
    return {
      ...withSeverity,
      passed: meetsMinimum,
      details: {
        ...result.details,
        policyMinimumPercentage: minimum,
        policyMinimumPassed: meetsMinimum,
      },
    };
  });
  const failed = results.filter((r) => !r.passed);
  const errorFailed = failed.filter((r) => rules.find((rule) => rule.ruleId === r.ruleId)?.severity === "ERROR");
  const overall = errorFailed.length ? "FAILED" : failed.length ? "WARNING" : "PASSED";
  return {
    dataSourceId,
    startedAt,
    completedAt: new Date().toISOString(),
    overallStatus: overall,
    totalRulesChecked: rules.length,
    passedRulesCount: results.length - failed.length,
    failedRulesCount: failed.length,
    results,
    configurationErrors: [],
    policy,
  };
}

/** Public per-rule configuration validator (transport/contract boundary). */
export function validateDataQualityRuleDefinition(rule: DataQualityRuleDefinition): { valid: boolean; errors: string[] } {
  const errors = validateRuleConfig(rule);
  return { valid: errors.length === 0, errors };
}
