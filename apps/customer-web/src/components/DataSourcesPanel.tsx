import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent, FormEvent, JSX } from "react";
import { DATA_SOURCE_CONNECTOR_TYPES } from "@nuweraa/shared";
import {
  ApiRequestError,
  approveFieldMappingVersion,
  createFieldMappingDraft,
  createSemanticVariable,
  disableDataSource,
  discoverPhysicalFields,
  fetchDataSources,
  fetchDataSourceActivationRequests,
  fetchDataSourceCredentialStatus,
  fetchDataSourceUploads,
  fetchFieldMappings,
  fetchPhysicalFields,
  fetchSemanticVariables,
  ingestCsvForKpi,
  registerDataSource,
  requestDataSourceActivation,
  reviewDataSourceActivationRequest,
  saveDataSourceCredentials,
  testDataSourceConnection,
  uploadDataSourceCsv,
  validateDataSource,
  type CustomerActorView,
  type DataSourceActivationRequestView,
  type DataSourceConnectionTestResultView,
  type DataSourceConnectorType,
  type DataSourceView,
  type FieldMappingVersionView,
  type ImportBatchView,
  type IngestCsvBatchResultView,
  type PhysicalFieldView,
  type SemanticVariableView,
} from "../api";
import { hasPermission, isTenantSuspended } from "../navigation";
import { Icon } from "./Icons";

interface RegistrationFormState {
  readonly name: string;
  readonly connectorType: DataSourceConnectorType;
  readonly csvDelimiter: string;
  readonly csvQuoteChar: string;
  readonly csvHasHeader: boolean;
  readonly csvEncoding: "utf-8" | "ascii" | "latin1";
  readonly csvSkipRows: string;
  readonly excelSheetName: string;
  readonly excelSheetIndex: string;
  readonly excelHasHeader: boolean;
  readonly excelSkipRows: string;
  readonly dbHost: string;
  readonly dbPort: string;
  readonly dbDatabase: string;
  readonly dbUsername: string;
  readonly dbSsl: boolean;
  readonly dbSchema: string;
  readonly dbTable: string;
  readonly restEndpointUrl: string;
  readonly restMethod: "GET" | "POST";
  readonly restRootJsonPath: string;
}

const INITIAL_FORM: RegistrationFormState = {
  name: "",
  connectorType: "CSV",
  csvDelimiter: ",",
  csvQuoteChar: '"',
  csvHasHeader: true,
  csvEncoding: "utf-8",
  csvSkipRows: "0",
  excelSheetName: "",
  excelSheetIndex: "0",
  excelHasHeader: true,
  excelSkipRows: "0",
  dbHost: "",
  dbPort: "5432",
  dbDatabase: "",
  dbUsername: "",
  dbSsl: true,
  dbSchema: "",
  dbTable: "",
  restEndpointUrl: "",
  restMethod: "GET",
  restRootJsonPath: "",
};

type CredentialUiStatus =
  | "CONFIGURED"
  | "NOT_CONFIGURED"
  | "UNKNOWN";

function describeError(err: unknown, fallback: string): string {
  if (err instanceof ApiRequestError) {
    return err.traceId ? `${err.message} (trace ${err.traceId})` : err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function lifecycleTone(state: string): string {
  switch (state) {
    case "ACTIVE":
      return "tone-ready";
    case "TESTING":
      return "tone-degraded";
    case "FAILED":
    case "DISABLED":
      return "tone-unavailable";
    default:
      return "tone-neutral";
  }
}

function credentialLabel(status: CredentialUiStatus | undefined): string {
  switch (status) {
    case "CONFIGURED":
      return "Configured";
    case "NOT_CONFIGURED":
      return "Not configured";
    default:
      return "Status unavailable";
  }
}

function credentialTone(status: CredentialUiStatus | undefined): string {
  switch (status) {
    case "CONFIGURED":
      return "tone-ready";
    case "NOT_CONFIGURED":
      return "tone-neutral";
    default:
      return "tone-degraded";
  }
}

function parseIntegerField(value: string, label: string, min = 0): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole number.`);
  }
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < min || parsed > 1_000_000) {
    throw new Error(`${label} is out of range.`);
  }
  return parsed;
}

function buildConnectionConfig(
  form: RegistrationFormState,
): Record<string, unknown> {
  switch (form.connectorType) {
    case "CSV":
      return {
        delimiter: form.csvDelimiter,
        quoteChar: form.csvQuoteChar,
        hasHeader: form.csvHasHeader,
        encoding: form.csvEncoding,
        skipRows: parseIntegerField(form.csvSkipRows, "CSV skip rows"),
      };
    case "EXCEL": {
      const config: Record<string, unknown> = {
        sheetIndex: parseIntegerField(form.excelSheetIndex, "Sheet index"),
        hasHeader: form.excelHasHeader,
        skipRows: parseIntegerField(form.excelSkipRows, "Excel skip rows"),
      };
      if (form.excelSheetName.trim()) config.sheetName = form.excelSheetName.trim();
      return config;
    }
    case "POSTGRESQL":
    case "MYSQL":
    case "MSSQL": {
      const config: Record<string, unknown> = {
        host: form.dbHost.trim(),
        port: parseIntegerField(form.dbPort, "Port", 1),
        database: form.dbDatabase.trim(),
        username: form.dbUsername.trim(),
        ssl: form.dbSsl,
      };
      if (form.dbSchema.trim()) config.schema = form.dbSchema.trim();
      if (form.dbTable.trim()) config.table = form.dbTable.trim();
      return config;
    }
    case "REST":
    case "GOOGLE_SHEETS": {
      const config: Record<string, unknown> = {
        endpointUrl: form.restEndpointUrl.trim(),
        method: form.restMethod,
      };
      if (form.restRootJsonPath.trim()) {
        config.rootJsonPath = form.restRootJsonPath.trim();
      }
      return config;
    }
  }
}

export function DataSourcesPanel({
  actor,
}: {
  readonly actor: CustomerActorView;
}): JSX.Element {
  const suspended = isTenantSuspended(actor);
  const isSourceRole = actor.role === "SUPER_ADMIN" || actor.role === "ADMIN";
  const hasAdminister = hasPermission(actor.permissionCodes, "ADMINISTER");
  const canRead =
    isSourceRole &&
    (hasPermission(actor.permissionCodes, "VIEW") ||
      (actor.role === "SUPER_ADMIN" && hasAdminister));
  const canManage = isSourceRole && hasAdminister && !suspended;
  const canReview = actor.role === "SUPER_ADMIN" && hasAdminister && !suspended;

  const [sources, setSources] = useState<readonly DataSourceView[]>([]);
  const [credentialStatuses, setCredentialStatuses] = useState<
    Readonly<Record<string, CredentialUiStatus>>
  >({});
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    readonly kind: "success" | "error";
    readonly message: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [connectionTests, setConnectionTests] = useState<
    Readonly<Record<string, DataSourceConnectionTestResultView>>
  >({});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createdSourceId, setCreatedSourceId] = useState<string | null>(null);

  const [form, setForm] = useState<RegistrationFormState>(INITIAL_FORM);
  const [credentialName, setCredentialName] = useState<string>("password");
  const [credentialValue, setCredentialValue] = useState<string>("");
  const [activationNote, setActivationNote] = useState<string>("");
  const [reviewNote, setReviewNote] = useState<string>("");

  const [activationRequests, setActivationRequests] = useState<
    readonly DataSourceActivationRequestView[]
  >([]);
  const [requestsLoading, setRequestsLoading] = useState<boolean>(false);
  const [requestsRefreshKey, setRequestsRefreshKey] = useState<number>(0);

  const [uploadFileName, setUploadFileName] = useState<string>("");
  const [uploadFileSize, setUploadFileSize] = useState<number>(0);
  const [uploadMimeType, setUploadMimeType] = useState<string>("text/csv");
  const [uploadContent, setUploadContent] = useState<string>("");
  const [requiredColumnsInput, setRequiredColumnsInput] = useState<string>("");
  const [duplicateKeyColumnInput, setDuplicateKeyColumnInput] = useState<string>("");
  const [latestUploadResult, setLatestUploadResult] = useState<ImportBatchView | null>(null);
  const [uploadBatches, setUploadBatches] = useState<readonly ImportBatchView[]>([]);
  const [uploadsLoading, setUploadsLoading] = useState<boolean>(false);

  const [physicalFields, setPhysicalFields] = useState<readonly PhysicalFieldView[]>([]);
  const [semanticVariables, setSemanticVariables] = useState<readonly SemanticVariableView[]>([]);
  const [fieldMappings, setFieldMappings] = useState<readonly FieldMappingVersionView[]>([]);
  const [semVarCode, setSemVarCode] = useState<string>("");
  const [semVarName, setSemVarName] = useState<string>("");
  const [semVarDataType, setSemVarDataType] = useState<string>("DECIMAL");
  const [mapPhysicalFieldName, setMapPhysicalFieldName] = useState<string>("");
  const [mapSemanticVarCode, setMapSemanticVarCode] = useState<string>("");
  const [mapMultiplier, setMapMultiplier] = useState<string>("");
  const [ingestResult, setIngestResult] = useState<IngestCsvBatchResultView | null>(null);

  const createdSource =
    sources.find((source) => source.id === createdSourceId) ?? null;
  const selectedSource =
    sources.find((source) => source.id === selectedId) ?? sources[0] ?? null;

  const loadSources = useCallback(async (): Promise<void> => {
    if (!canRead) {
      setSources([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchDataSources();
      setSources(rows);
      const statusPairs = await Promise.all(
        rows.map(async (row): Promise<[string, CredentialUiStatus]> => {
          try {
            const status = await fetchDataSourceCredentialStatus(row.id);
            return [row.id, status.credentialStatus];
          } catch {
            return [row.id, "UNKNOWN"];
          }
        }),
      );
      setCredentialStatuses(Object.fromEntries(statusPairs));
      setSelectedId((prev) =>
        prev && rows.some((row) => row.id === prev) ? prev : rows[0]?.id ?? null,
      );
    } catch (err: unknown) {
      setLoadError(describeError(err, "Unable to load data sources."));
    } finally {
      setLoading(false);
    }
  }, [canRead]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  useEffect(() => {
    if (!selectedSource) {
      setActivationRequests([]);
      setUploadBatches([]);
      setLatestUploadResult(null);
      setPhysicalFields([]);
      setFieldMappings([]);
      setIngestResult(null);
      return;
    }
    let cancelled = false;
    setRequestsLoading(true);
    setUploadsLoading(true);
    void fetchDataSourceActivationRequests(selectedSource.id)
      .then((rows) => {
        if (!cancelled) setActivationRequests(rows);
      })
      .catch(() => {
        if (!cancelled) setActivationRequests([]);
      })
      .finally(() => {
        if (!cancelled) setRequestsLoading(false);
      });
    void fetchDataSourceUploads(selectedSource.id)
      .then((rows) => {
        if (!cancelled) setUploadBatches(rows);
      })
      .catch(() => {
        if (!cancelled) setUploadBatches([]);
      })
      .finally(() => {
        if (!cancelled) setUploadsLoading(false);
      });
    void fetchPhysicalFields(selectedSource.id)
      .then((rows) => {
        if (!cancelled) setPhysicalFields(rows);
      })
      .catch(() => {
        if (!cancelled) setPhysicalFields([]);
      });
    void fetchSemanticVariables()
      .then((rows) => {
        if (!cancelled) setSemanticVariables(rows);
      })
      .catch(() => {
        if (!cancelled) setSemanticVariables([]);
      });
    void fetchFieldMappings(selectedSource.id)
      .then((rows) => {
        if (!cancelled) setFieldMappings(rows);
      })
      .catch(() => {
        if (!cancelled) setFieldMappings([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSource?.id, requestsRefreshKey]);

  function updateForm(patch: Partial<RegistrationFormState>): void {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  async function refreshAfterMutation(): Promise<void> {
    await loadSources();
    setRequestsRefreshKey((value) => value + 1);
  }

  async function handleRegister(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!canManage) return;
    const name = form.name.trim();
    if (!name) {
      setFeedback({ kind: "error", message: "Data source display name is required." });
      return;
    }
    let connectionConfig: Record<string, unknown>;
    try {
      connectionConfig = buildConnectionConfig(form);
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: err instanceof Error ? err.message : "Invalid connector configuration.",
      });
      return;
    }
    setBusyAction("register");
    setFeedback(null);
    try {
      const created = await registerDataSource({
        name,
        connectorType: form.connectorType,
        connectionConfig,
      });
      setCreatedSourceId(created.id);
      setSelectedId(created.id);
      setForm(INITIAL_FORM);
      setCredentialName("password");
      setCredentialValue("");
      setActivationNote("");
      await refreshAfterMutation();
      setSelectedId(created.id);
      setFeedback({
        kind: "success",
        message: `Registered "${created.name}" in DRAFT state. Store credentials (write-only) and run configuration validation before requesting activation.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to register data source."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveCredentials(
    event: FormEvent,
    target: DataSourceView,
  ): Promise<void> {
    event.preventDefault();
    if (!canManage) return;
    const name = credentialName.trim();
    const value = credentialValue;
    if (!name || !value.trim()) {
      setCredentialValue("");
      setFeedback({
        kind: "error",
        message: "Credential name and secret value are required.",
      });
      return;
    }
    setBusyAction("credentials");
    setFeedback(null);
    setCredentialValue("");
    try {
      const result = await saveDataSourceCredentials(target.id, { [name]: value });
      setCredentialStatuses((prev) => ({
        ...prev,
        [target.id]: result.credentialStatus,
      }));
      setCredentialName("password");
      setFeedback({
        kind: "success",
        message: `Credentials stored for "${target.name}". Secret values are never returned or displayed again.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to store data source credentials."),
      });
    } finally {
      setCredentialValue("");
      setBusyAction(null);
    }
  }

  async function handleValidate(target: DataSourceView): Promise<void> {
    if (!canManage) return;
    setBusyAction(`validate:${target.id}`);
    setFeedback(null);
    try {
      const result = await validateDataSource(target.id);
      await refreshAfterMutation();
      if (result.validation.outcome === "PASSED") {
        setFeedback({
          kind: "success",
          message: `Connector configuration validation passed for "${target.name}". Source moved to TESTING.`,
        });
      } else {
        setFeedback({
          kind: "error",
          message: `Connector configuration validation failed for "${target.name}": ${
            result.validation.errors.join(" ") || "Configuration did not pass server-side checks."
          }`,
        });
      }
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to validate connector configuration."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTestConnection(target: DataSourceView): Promise<void> {
    if (!canManage) return;
    setBusyAction(`connection-test:${target.id}`);
    setFeedback(null);
    try {
      const result = await testDataSourceConnection(target.id);
      setConnectionTests((prev) => ({
        ...prev,
        [target.id]: result.connectionTest,
      }));
      await refreshAfterMutation();
      if (result.connectionTest.success) {
        const discovered = result.connectionTest.schemaDiscovered?.length ?? 0;
        setFeedback({
          kind: "success",
          message: `Connection test passed for "${target.name}" in ${result.connectionTest.latencyMs} ms${
            discovered > 0 ? ` with ${discovered} discovered field(s)` : ""
          }.`,
        });
      } else {
        setFeedback({
          kind: "error",
          message: `Connection test failed for "${target.name}": ${
            result.connectionTest.sanitizedError ??
            result.connectionTest.message ??
            "Connection did not pass runtime checks."
          }`,
        });
      }
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to run data source connection test."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRequestActivation(target: DataSourceView): Promise<void> {
    if (!canManage) return;
    setBusyAction(`activate:${target.id}`);
    setFeedback(null);
    try {
      const note = activationNote.trim();
      const created = await requestDataSourceActivation(target.id, {
        ...(note ? { requestNote: note } : {}),
      });
      setActivationNote("");
      await refreshAfterMutation();
      setFeedback({
        kind: "success",
        message: `Activation request ${created.id} recorded with status ${created.status}. Approval requires passed validation runs, mapped fields, and quality policy evidence.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to request data source activation."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReviewRequest(
    target: DataSourceView,
    requestId: string,
    decision: "APPROVED" | "REJECTED",
  ): Promise<void> {
    if (!canReview) return;
    setBusyAction(`review:${requestId}`);
    setFeedback(null);
    try {
      const note = reviewNote.trim();
      const result = await reviewDataSourceActivationRequest(target.id, requestId, {
        decision,
        ...(note ? { reviewNote: note } : {}),
      });
      setReviewNote("");
      await refreshAfterMutation();
      setFeedback({
        kind: "success",
        message: `Activation request ${decision.toLowerCase()}. Source lifecycle is now ${result.dataSource.lifecycleState}.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to review activation request."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDisable(target: DataSourceView): Promise<void> {
    if (!canManage) return;
    setBusyAction(`disable:${target.id}`);
    setFeedback(null);
    try {
      await disableDataSource(target.id);
      await refreshAfterMutation();
      setFeedback({
        kind: "success",
        message: `Data source "${target.name}" disabled.`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to disable data source."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCsvFileSelected(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) {
      setUploadFileName("");
      setUploadFileSize(0);
      setUploadMimeType("text/csv");
      setUploadContent("");
      return;
    }
    const text = await file.text();
    setUploadFileName(file.name);
    setUploadFileSize(file.size);
    setUploadMimeType(file.type && file.type.includes("csv") ? file.type : "text/csv");
    setUploadContent(text);
  }

  async function handleUploadCsv(event: FormEvent, target: DataSourceView): Promise<void> {
    event.preventDefault();
    if (!canManage) return;
    if (!uploadFileName || !uploadContent) {
      setFeedback({ kind: "error", message: "Select a non-empty CSV file to upload." });
      return;
    }
    const requiredColumns = requiredColumnsInput
      .split(",")
      .map((col) => col.trim())
      .filter((col) => col.length > 0);
    const duplicateKeyColumn = duplicateKeyColumnInput.trim();
    setBusyAction(`upload:${target.id}`);
    setFeedback(null);
    try {
      const result = await uploadDataSourceCsv(target.id, {
        descriptor: {
          fileName: uploadFileName,
          size: uploadFileSize,
          mimeType: uploadMimeType || "text/csv",
        },
        content: uploadContent,
        qualityContract: duplicateKeyColumn
          ? { requiredColumns, duplicateKeyColumn }
          : { requiredColumns },
      });
      setLatestUploadResult(result);
      setRequestsRefreshKey((value) => value + 1);
      setFeedback({
        kind: result.status === "ACCEPTED" ? "success" : "error",
        message:
          result.status === "ACCEPTED"
            ? `CSV "${result.fileName}" accepted (${result.quality.acceptedRows}/${result.quality.totalRows} rows passed quality checks).`
            : `CSV "${result.fileName}" rejected (${result.quality.rejectedRows}/${result.quality.totalRows} rows failed quality checks).`,
      });
    } catch (err: unknown) {
      setFeedback({
        kind: "error",
        message: describeError(err, "Unable to upload CSV."),
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDiscoverFields(target: DataSourceView): Promise<void> {
    if (!canManage) return;
    if (!uploadContent.trim()) {
      setFeedback({ kind: "error", message: "Select a CSV file above first to infer physical fields." });
      return;
    }
    setBusyAction(`discover:${target.id}`);
    setFeedback(null);
    try {
      const discovered = await discoverPhysicalFields(target.id, { csvContent: uploadContent });
      setRequestsRefreshKey((value) => value + 1);
      setFeedback({
        kind: "success",
        message: `Discovered ${discovered.length} physical field(s) for "${target.name}".`,
      });
    } catch (err: unknown) {
      setFeedback({ kind: "error", message: describeError(err, "Unable to discover physical fields.") });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateSemanticVariable(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!canManage) return;
    if (!semVarCode.trim() || !semVarName.trim()) {
      setFeedback({ kind: "error", message: "Semantic variable code and name are required." });
      return;
    }
    setBusyAction("create-semvar");
    setFeedback(null);
    try {
      const created = await createSemanticVariable({
        code: semVarCode.trim(),
        name: semVarName.trim(),
        dataType: semVarDataType,
      });
      setSemVarCode("");
      setSemVarName("");
      setRequestsRefreshKey((value) => value + 1);
      setFeedback({ kind: "success", message: `Created semantic variable "${created.code}".` });
    } catch (err: unknown) {
      setFeedback({ kind: "error", message: describeError(err, "Unable to create semantic variable.") });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveDraftMapping(event: FormEvent, target: DataSourceView): Promise<void> {
    event.preventDefault();
    if (!canManage) return;
    if (!mapPhysicalFieldName.trim() || !mapSemanticVarCode.trim()) {
      setFeedback({ kind: "error", message: "Select both a physical field and a semantic variable." });
      return;
    }
    const multNum = mapMultiplier.trim() ? Number(mapMultiplier.trim()) : undefined;
    if (multNum !== undefined && !Number.isFinite(multNum)) {
      setFeedback({ kind: "error", message: "Multiplier must be a finite number." });
      return;
    }
    setBusyAction(`map-draft:${target.id}`);
    setFeedback(null);
    try {
      const created = await createFieldMappingDraft(target.id, {
        physicalFieldName: mapPhysicalFieldName.trim(),
        semanticVariableCode: mapSemanticVarCode.trim(),
        ...(multNum !== undefined ? { transformation: { multiplier: multNum } } : {}),
      });
      setMapMultiplier("");
      setRequestsRefreshKey((value) => value + 1);
      setFeedback({
        kind: "success",
        message: `Saved DRAFT mapping v${created.version} (${created.physicalFieldName} -> ${created.semanticVariableCode}).`,
      });
    } catch (err: unknown) {
      setFeedback({ kind: "error", message: describeError(err, "Unable to save draft mapping.") });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleApproveMapping(target: DataSourceView, mappingId: string): Promise<void> {
    if (!canManage) return;
    setBusyAction(`map-approve:${mappingId}`);
    setFeedback(null);
    try {
      const approved = await approveFieldMappingVersion(target.id, mappingId);
      setRequestsRefreshKey((value) => value + 1);
      setFeedback({
        kind: "success",
        message: `Approved mapping v${approved.version} (${approved.physicalFieldName} -> ${approved.semanticVariableCode}) as ACTIVE.`,
      });
    } catch (err: unknown) {
      setFeedback({ kind: "error", message: describeError(err, "Unable to approve mapping version.") });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleIngestForKpi(target: DataSourceView): Promise<void> {
    if (!canManage) return;
    if (!uploadContent.trim()) {
      setFeedback({ kind: "error", message: "Select a CSV file above first to ingest for KPI evaluation." });
      return;
    }
    setBusyAction(`ingest:${target.id}`);
    setFeedback(null);
    try {
      const res = await ingestCsvForKpi(target.id, {
        fileName: uploadFileName || "upload.csv",
        content: uploadContent,
      });
      setIngestResult(res);
      setRequestsRefreshKey((value) => value + 1);
      setFeedback({
        kind: "success",
        message: `Ingested KPI batch ${res.batchId} (${res.valuesEmitted} values, status ${res.overallStatus}).`,
      });
    } catch (err: unknown) {
      setFeedback({ kind: "error", message: describeError(err, "Unable to ingest CSV batch for KPI.") });
    } finally {
      setBusyAction(null);
    }
  }

  function renderConfigFields(): JSX.Element {
    if (form.connectorType === "CSV") {
      return (
        <div className="data-sources-config-grid" data-testid="csv-config-fields">
          <div className="form-field">
            <label htmlFor="ds-csv-delimiter">Delimiter</label>
            <input
              id="ds-csv-delimiter"
              type="text"
              maxLength={1}
              value={form.csvDelimiter}
              onChange={(event) => updateForm({ csvDelimiter: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-csv-quote">Quote Character</label>
            <input
              id="ds-csv-quote"
              type="text"
              maxLength={1}
              value={form.csvQuoteChar}
              onChange={(event) => updateForm({ csvQuoteChar: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-csv-encoding">Encoding</label>
            <select
              id="ds-csv-encoding"
              value={form.csvEncoding}
              onChange={(event) =>
                updateForm({
                  csvEncoding: event.target.value as RegistrationFormState["csvEncoding"],
                })
              }
              disabled={busyAction !== null}
            >
              <option value="utf-8">utf-8</option>
              <option value="ascii">ascii</option>
              <option value="latin1">latin1</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="ds-csv-skip-rows">Skip Rows</label>
            <input
              id="ds-csv-skip-rows"
              type="number"
              min={0}
              value={form.csvSkipRows}
              onChange={(event) => updateForm({ csvSkipRows: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <label className="data-source-checkbox">
            <input
              type="checkbox"
              checked={form.csvHasHeader}
              onChange={(event) => updateForm({ csvHasHeader: event.target.checked })}
              disabled={busyAction !== null}
            />
            <span>First row contains headers</span>
          </label>
          <p className="detail-label">
            CSV content is uploaded separately in DEMO_07; registration stores only parser
            configuration. Credentials must not be placed in connection configuration.
          </p>
        </div>
      );
    }
    if (form.connectorType === "EXCEL") {
      return (
        <div className="data-sources-config-grid" data-testid="excel-config-fields">
          <div className="form-field">
            <label htmlFor="ds-excel-sheet-name">Sheet Name (optional)</label>
            <input
              id="ds-excel-sheet-name"
              type="text"
              maxLength={128}
              value={form.excelSheetName}
              onChange={(event) => updateForm({ excelSheetName: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-excel-sheet-index">Sheet Index</label>
            <input
              id="ds-excel-sheet-index"
              type="number"
              min={0}
              value={form.excelSheetIndex}
              onChange={(event) => updateForm({ excelSheetIndex: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-excel-skip-rows">Skip Rows</label>
            <input
              id="ds-excel-skip-rows"
              type="number"
              min={0}
              value={form.excelSkipRows}
              onChange={(event) => updateForm({ excelSkipRows: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <label className="data-source-checkbox">
            <input
              type="checkbox"
              checked={form.excelHasHeader}
              onChange={(event) => updateForm({ excelHasHeader: event.target.checked })}
              disabled={busyAction !== null}
            />
            <span>First row contains headers</span>
          </label>
          <p className="detail-label">
            Workbook content is uploaded separately in DEMO_07; registration stores parser
            configuration only.
          </p>
        </div>
      );
    }
    if (
      form.connectorType === "POSTGRESQL" ||
      form.connectorType === "MYSQL" ||
      form.connectorType === "MSSQL"
    ) {
      return (
        <div className="data-sources-config-grid" data-testid="database-config-fields">
          <div className="form-field">
            <label htmlFor="ds-db-host">Database Host</label>
            <input
              id="ds-db-host"
              type="text"
              maxLength={253}
              placeholder="db.example.com"
              value={form.dbHost}
              onChange={(event) => updateForm({ dbHost: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-db-port">Port</label>
            <input
              id="ds-db-port"
              type="number"
              min={1}
              max={65535}
              value={form.dbPort}
              onChange={(event) => updateForm({ dbPort: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-db-database">Database Name</label>
            <input
              id="ds-db-database"
              type="text"
              maxLength={128}
              value={form.dbDatabase}
              onChange={(event) => updateForm({ dbDatabase: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-db-username">Username</label>
            <input
              id="ds-db-username"
              type="text"
              maxLength={128}
              value={form.dbUsername}
              onChange={(event) => updateForm({ dbUsername: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-db-schema">Schema (optional)</label>
            <input
              id="ds-db-schema"
              type="text"
              maxLength={128}
              value={form.dbSchema}
              onChange={(event) => updateForm({ dbSchema: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <div className="form-field">
            <label htmlFor="ds-db-table">Table (optional)</label>
            <input
              id="ds-db-table"
              type="text"
              maxLength={128}
              value={form.dbTable}
              onChange={(event) => updateForm({ dbTable: event.target.value })}
              disabled={busyAction !== null}
            />
          </div>
          <label className="data-source-checkbox">
            <input
              type="checkbox"
              checked={form.dbSsl}
              onChange={(event) => updateForm({ dbSsl: event.target.checked })}
              disabled={busyAction !== null}
            />
            <span>Require SSL</span>
          </label>
          <p className="detail-label">
            Loopback, private, link-local, and metadata hosts are rejected. Database passwords
            must be stored through the write-only credential flow.
          </p>
        </div>
      );
    }
    return (
      <div className="data-sources-config-grid" data-testid="rest-config-fields">
        <div className="form-field">
          <label htmlFor="ds-rest-url">HTTPS Endpoint URL</label>
          <input
            id="ds-rest-url"
            type="url"
            maxLength={2048}
            placeholder="https://api.example.com/metrics"
            value={form.restEndpointUrl}
            onChange={(event) => updateForm({ restEndpointUrl: event.target.value })}
            disabled={busyAction !== null}
          />
        </div>
        <div className="form-field">
          <label htmlFor="ds-rest-method">HTTP Method</label>
          <select
            id="ds-rest-method"
            value={form.restMethod}
            onChange={(event) =>
              updateForm({
                restMethod: event.target.value as RegistrationFormState["restMethod"],
              })
            }
            disabled={busyAction !== null}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="ds-rest-json-path">Root JSON Path (optional)</label>
          <input
            id="ds-rest-json-path"
            type="text"
            maxLength={256}
            placeholder="data.records"
            value={form.restRootJsonPath}
            onChange={(event) => updateForm({ restRootJsonPath: event.target.value })}
            disabled={busyAction !== null}
          />
        </div>
        <p className="detail-label">
          Only https endpoints are accepted; loopback, private, link-local, metadata hosts, and
          embedded credentials are rejected. API keys and sensitive headers belong in the
          write-only credential flow, never in connection configuration.
        </p>
      </div>
    );
  }

  function renderCredentialForm(
    target: DataSourceView,
    keyPrefix: string,
  ): JSX.Element {
    const status = credentialStatuses[target.id];
    return (
      <form
        onSubmit={(event) => void handleSaveCredentials(event, target)}
        className="kpi-eval-form"
        data-testid={`data-source-credential-form-${keyPrefix}`}
      >
        <div className="data-sources-credential-head">
          <div>
            <h3>Secure Credential Entry</h3>
            <p className="detail-label">
              Credential values are write-only, encrypted at rest, and never echoed by the API.
            </p>
          </div>
          <span
            className={`status-pill ${credentialTone(status)}`}
            data-testid={`data-source-credential-status-${keyPrefix}`}
          >
            {credentialLabel(status)}
          </span>
        </div>
        <div className="data-sources-inline-fields">
          <div className="form-field">
            <label htmlFor={`${keyPrefix}-credential-name`}>Credential Name</label>
            <input
              id={`${keyPrefix}-credential-name`}
              type="text"
              maxLength={64}
              placeholder="e.g. apiKey"
              value={credentialName}
              onChange={(event) => setCredentialName(event.target.value)}
              disabled={busyAction !== null || !canManage}
            />
          </div>
          <div className="form-field">
            <label htmlFor={`${keyPrefix}-credential-value`}>
              Secret Value (write-only)
            </label>
            <input
              id={`${keyPrefix}-credential-value`}
              type="password"
              autoComplete="new-password"
              maxLength={512}
              placeholder="Never displayed after save"
              value={credentialValue}
              onChange={(event) => setCredentialValue(event.target.value)}
              disabled={busyAction !== null || !canManage}
            />
          </div>
        </div>
        <div className="data-sources-actions">
          <button
            type="submit"
            className="secondary-button"
            disabled={busyAction !== null || !canManage}
            data-testid={`data-source-save-credentials-${keyPrefix}`}
          >
            {busyAction === "credentials" ? "Saving credentials…" : "Save Credentials"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="content-stack" data-testid="data-sources-panel">
      {suspended && (
        <div className="suspended-banner" role="status" data-testid="data-sources-d033-notice">
          <Icon name="warning" />
          <div>
            <strong>D-033 Suspended Tenant · Data Source Mutations Disabled</strong>
            <p>
              Data source reads remain scoped to your session, while registration, credential
              changes, validation, and lifecycle mutations are blocked by server-side policy.
            </p>
          </div>
        </div>
      )}

      {!isSourceRole || !canRead ? (
        <section className="surface" data-testid="data-sources-readonly-notice">
          <div className="surface-toolbar">
            <div className="toolbar-title-group">
              <span className="section-icon-box">
                <Icon name="lock" />
              </span>
              <div>
                <h2>Data Source Registration</h2>
                <p>Read-only or unavailable for this session's role and permissions.</p>
              </div>
            </div>
            <span className="status-pill tone-neutral">Access Restricted</span>
          </div>
          <div className="gated-notice-box">
            <Icon name="lock" />
            <div>
              <strong>Data source management requires an authorized Super Admin or Admin</strong>
              <p>
                Server-side Role + Scope + Permission checks enforce access regardless of UI
                visibility. Contact your organization administrator if you need access.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="surface" aria-labelledby="data-sources-heading">
            <div className="surface-toolbar">
              <div className="toolbar-title-group">
                <span className="section-icon-box">
                  <Icon name="sources" />
                </span>
                <div>
                  <h2 id="data-sources-heading">Registered Data Sources</h2>
                  <p>
                    Organization-scoped source registry with connector type, lifecycle status,
                    credential configuration state, and validation actions.
                  </p>
                </div>
              </div>
              <div className="data-sources-toolbar-actions">
                <span
                  className={`status-pill ${suspended ? "tone-neutral" : "tone-ready"}`}
                  data-testid="data-sources-status-pill"
                >
                  {suspended ? "Read-Only · Suspended" : "DEMO_06 · Registration"}
                </span>
                <span className="count-label">{sources.length} source(s)</span>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void loadSources()}
                  disabled={loading || busyAction !== null}
                  data-testid="data-sources-refresh"
                >
                  <Icon name="refresh" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <div className="data-sources-scope-row" data-testid="data-sources-scope">
              <span className="detail-label">Owner Scope</span>
              <strong>{actor.organizationName ?? actor.organizationId}</strong>
              <small>
                Organization: <code>{actor.organizationId}</code> · Authorized scope:{" "}
                {actor.organizationUnitScopeIds.length} OU(s) · {actor.teamScopeIds.length}{" "}
                team(s)
              </small>
            </div>

            {feedback && (
              <div
                className={feedback.kind === "error" ? "api-error-banner" : "kpi-eval-result-box"}
                role={feedback.kind === "error" ? "alert" : "status"}
                data-testid="data-sources-feedback"
              >
                <div className={feedback.kind === "error" ? "api-error-header" : undefined}>
                  <Icon name={feedback.kind === "error" ? "error" : "check"} />
                  <strong>
                    {feedback.kind === "error" ? "Operation blocked" : "Action completed"}
                  </strong>
                </div>
                <p>{feedback.message}</p>
              </div>
            )}

            {loadError && (
              <div className="api-error-banner" role="alert" data-testid="data-sources-load-error">
                <div className="api-error-header">
                  <Icon name="error" />
                  <strong>Unable to load data sources</strong>
                </div>
                <p>{loadError}</p>
              </div>
            )}

            {loading && (
              <div className="gated-notice-box" role="status" data-testid="data-sources-loading">
                <Icon name="clock" />
                <div>
                  <strong>Loading registered data sources…</strong>
                  <p>Fetching organization-scoped sources and credential status.</p>
                </div>
              </div>
            )}

            {!loading && !loadError && sources.length === 0 && (
              <div className="kpi-empty-box" data-testid="data-sources-empty-state">
                <Icon name="sources" />
                <div>
                  <strong>No data sources registered yet</strong>
                  <p>
                    Register a supported connector below. New sources start in DRAFT and cannot
                    become ACTIVE without completed validation and approval evidence.
                  </p>
                </div>
              </div>
            )}

            {!loading && !loadError && sources.length > 0 && (
              <div className="kpi-table-scroll">
                <table className="kpi-table" data-testid="data-sources-list">
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Credential</th>
                      <th>Last Validation</th>
                      <th>Last Sync</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sources.map((source) => {
                      const status = credentialStatuses[source.id];
                      const isSelected = selectedSource?.id === source.id;
                      return (
                        <tr
                          key={source.id}
                          className={isSelected ? "kpi-table-row-selected" : undefined}
                        >
                          <td>
                            <strong>{source.name}</strong>
                            <div className="kpi-row-meta">
                              Created {formatTimestamp(source.createdAt)}
                            </div>
                          </td>
                          <td>
                            <code>{source.connectorType}</code>
                          </td>
                          <td>
                            <span
                              className={`status-pill ${lifecycleTone(source.lifecycleState)}`}
                              data-testid={`data-source-status-${source.id}`}
                            >
                              {source.lifecycleState}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`status-pill ${credentialTone(status)}`}
                              data-testid={`data-source-credential-status-${source.id}`}
                            >
                              {credentialLabel(status)}
                            </span>
                          </td>
                          <td>
                            <span className="detail-label">Awaiting DEMO_07 run</span>
                          </td>
                          <td>
                            <span className="detail-label">Not available</span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="secondary-button kpi-inspect-btn"
                              onClick={() => setSelectedId(source.id)}
                              aria-label={`Manage ${source.name}`}
                              data-testid={`data-source-select-${source.id}`}
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {!canManage && !suspended && (
            <div className="gated-notice-box" data-testid="data-source-readonly-notice">
              <Icon name="lock" />
              <div>
                <strong>Read-only data source view</strong>
                <p>
                  Your session can inspect data sources but lacks the ADMINISTER permission
                  required to register, configure credentials, validate, or change lifecycle
                  state.
                </p>
              </div>
            </div>
          )}

          {canManage && (
            <section className="surface" aria-labelledby="data-source-register-heading">
              <div className="surface-toolbar">
                <div className="toolbar-title-group">
                  <span className="section-icon-box">
                    <Icon name="sources" />
                  </span>
                  <div>
                    <h2 id="data-source-register-heading">Register Data Source · Step 1</h2>
                    <p>
                      Choose a supported connector, enter a display name, and provide safe
                      connector configuration. Secrets are never accepted in this form.
                    </p>
                  </div>
                </div>
                <span className="status-pill tone-neutral">DRAFT on Registration</span>
              </div>

              <form
                className="kpi-eval-form"
                onSubmit={(event) => void handleRegister(event)}
                data-testid="data-source-registration-form"
              >
                <div className="data-sources-inline-fields">
                  <div className="form-field">
                    <label htmlFor="ds-name">Display Name</label>
                    <input
                      id="ds-name"
                      type="text"
                      maxLength={160}
                      placeholder="e.g. November POS Sales Export"
                      value={form.name}
                      onChange={(event) => updateForm({ name: event.target.value })}
                      disabled={busyAction !== null || !canManage}
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="ds-connector">Supported Connector Type</label>
                    <select
                      id="ds-connector"
                      value={form.connectorType}
                      onChange={(event) =>
                        updateForm({
                          connectorType: event.target.value as DataSourceConnectorType,
                        })
                      }
                      disabled={busyAction !== null || !canManage}
                    >
                      {DATA_SOURCE_CONNECTOR_TYPES.map((connectorType) => (
                        <option key={connectorType} value={connectorType}>
                          {connectorType}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {renderConfigFields()}

                <div className="data-sources-actions">
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={busyAction !== null || !canManage}
                    data-testid="data-source-register-submit"
                  >
                    {busyAction === "register"
                      ? "Registering…"
                      : "Register Data Source (DRAFT)"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {canManage && createdSource && (
            <section
              className="surface"
              aria-labelledby="data-source-wizard-step2-heading"
              data-testid="data-source-wizard-step2"
            >
              <div className="surface-toolbar">
                <div className="toolbar-title-group">
                  <span className="section-icon-box">
                    <Icon name="lock" />
                  </span>
                  <div>
                    <h2 id="data-source-wizard-step2-heading">
                      Register Data Source · Step 2: Credentials &amp; Validation
                    </h2>
                    <p>
                      <strong>{createdSource.name}</strong> ({createdSource.connectorType}) is{" "}
                      <code>{createdSource.lifecycleState}</code>. Store credentials through the
                      secure flow, then validate the connector configuration.
                    </p>
                  </div>
                </div>
                <span
                  className={`status-pill ${lifecycleTone(createdSource.lifecycleState)}`}
                  data-testid="data-source-wizard-status"
                >
                  {createdSource.lifecycleState}
                </span>
              </div>

              {renderCredentialForm(createdSource, "wizard")}

              <div className="data-sources-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void handleValidate(createdSource)}
                  disabled={busyAction !== null || createdSource.lifecycleState === "DISABLED"}
                  data-testid="data-source-wizard-validate"
                >
                  {busyAction === `validate:${createdSource.id}`
                    ? "Validating…"
                    : "Validate Connector Configuration"}
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    setCreatedSourceId(null);
                    setForm(INITIAL_FORM);
                    setCredentialName("password");
                    setCredentialValue("");
                    setFeedback(null);
                  }}
                  disabled={busyAction !== null}
                >
                  Register Another Source
                </button>
              </div>
            </section>
          )}

          {selectedSource && (
            <section
              className="surface"
              aria-labelledby="data-source-details-heading"
              data-testid="data-source-details"
            >
              <div className="surface-toolbar">
                <div className="toolbar-title-group">
                  <span className="section-icon-box">
                    <Icon name="shield" />
                  </span>
                  <div>
                    <h2 id="data-source-details-heading">{selectedSource.name}</h2>
                    <p>
                      Source ID: <code>{selectedSource.id}</code> · Registered{" "}
                      {formatTimestamp(selectedSource.createdAt)}
                    </p>
                  </div>
                </div>
                <span
                  className={`status-pill ${lifecycleTone(selectedSource.lifecycleState)}`}
                  data-testid="data-source-details-status"
                >
                  {selectedSource.lifecycleState}
                </span>
              </div>

              <div className="actor-detail-grid" data-testid="data-source-detail-grid">
                <article className="detail-tile">
                  <span className="detail-label">Connector Type</span>
                  <strong>{selectedSource.connectorType}</strong>
                  <small>Supported connector allowlist enforced server-side</small>
                </article>
                <article className="detail-tile">
                  <span className="detail-label">Lifecycle State</span>
                  <strong>{selectedSource.lifecycleState}</strong>
                  <small>
                    Activated: {formatTimestamp(selectedSource.activatedAt)} · Disabled:{" "}
                    {formatTimestamp(selectedSource.disabledAt)}
                  </small>
                </article>
                <article className="detail-tile">
                  <span className="detail-label">Credential Status</span>
                  <strong>{credentialLabel(credentialStatuses[selectedSource.id])}</strong>
                  <small>Secret values and storage references are never returned</small>
                </article>
                <article className="detail-tile">
                  <span className="detail-label">Activation Requests</span>
                  <strong>{activationRequests.length}</strong>
                  <small>
                    {requestsLoading
                      ? "Loading request history…"
                      : "Requests require validation evidence before approval"}
                  </small>
                </article>
              </div>

              {canManage && selectedSource.id !== createdSource?.id && (
                <div className="data-sources-section-gap">
                  {renderCredentialForm(selectedSource, "selected")}
                </div>
              )}

              {canManage && (
                <div className="data-sources-actions data-sources-section-gap">
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => void handleValidate(selectedSource)}
                    disabled={
                      busyAction !== null ||
                      selectedSource.lifecycleState === "ACTIVE" ||
                      selectedSource.lifecycleState === "DISABLED"
                    }
                    data-testid="data-source-validate-action"
                  >
                    {busyAction === `validate:${selectedSource.id}`
                      ? "Validating…"
                      : "Validate Configuration"}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void handleTestConnection(selectedSource)}
                    disabled={
                      busyAction !== null ||
                      selectedSource.lifecycleState === "ACTIVE" ||
                      selectedSource.lifecycleState === "DISABLED"
                    }
                    data-testid="data-source-connection-test-action"
                  >
                    {busyAction === `connection-test:${selectedSource.id}`
                      ? "Testing Connection…"
                      : "Test Connection"}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void handleDisable(selectedSource)}
                    disabled={
                      busyAction !== null || selectedSource.lifecycleState === "DISABLED"
                    }
                    data-testid="data-source-disable-action"
                  >
                    {busyAction === `disable:${selectedSource.id}`
                      ? "Disabling…"
                      : "Disable Source"}
                  </button>
                </div>
              )}

              {connectionTests[selectedSource.id] && (
                <div className="data-sources-section-gap" data-testid="data-source-connection-test-result">
                  <p
                    className={
                      connectionTests[selectedSource.id]!.success
                        ? "form-success"
                        : "form-error"
                    }
                  >
                    Last connection test {connectionTests[selectedSource.id]!.success ? "passed" : "failed"}{" "}
                    at {formatTimestamp(connectionTests[selectedSource.id]!.testedAt)} (
                    {connectionTests[selectedSource.id]!.latencyMs} ms)
                    {connectionTests[selectedSource.id]!.errorCode
                      ? ` — ${connectionTests[selectedSource.id]!.errorCode}`
                      : ""}
                    :{" "}
                    {connectionTests[selectedSource.id]!.sanitizedError ??
                      connectionTests[selectedSource.id]!.message}
                  </p>
                </div>
              )}

              {canManage && (
                <div className="data-sources-request-block">
                  <h3>Request Activation</h3>
                  <p className="detail-label">
                    Activation requires TESTING state plus passed validation runs, mapped semantic
                    fields, and quality policy evidence. Requests without evidence are blocked at
                    review time.
                  </p>
                  <div className="data-sources-inline-fields">
                    <div className="form-field">
                      <label htmlFor="ds-activation-note">Request Note (optional)</label>
                      <input
                        id="ds-activation-note"
                        type="text"
                        maxLength={500}
                        value={activationNote}
                        onChange={(event) => setActivationNote(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                  </div>
                  <div className="data-sources-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void handleRequestActivation(selectedSource)}
                      disabled={
                        busyAction !== null ||
                        selectedSource.lifecycleState !== "TESTING"
                      }
                      data-testid="data-source-request-activation"
                    >
                      {busyAction === `activate:${selectedSource.id}`
                        ? "Requesting…"
                        : "Request Activation"}
                    </button>
                  </div>
                </div>
              )}

              <div className="data-sources-request-block">
                <h3>Activation Requests</h3>
                {requestsLoading && (
                  <p className="detail-label" role="status">
                    Loading activation requests…
                  </p>
                )}
                {!requestsLoading && activationRequests.length === 0 && (
                  <p className="detail-label" data-testid="data-source-activation-empty">
                    No activation requests recorded for this source.
                  </p>
                )}
                {!requestsLoading && activationRequests.length > 0 && (
                  <div className="kpi-table-scroll">
                    <table className="kpi-table" data-testid="data-source-activation-requests">
                      <thead>
                        <tr>
                          <th>Requested</th>
                          <th>Status</th>
                          <th>Request Note</th>
                          <th>Review Note</th>
                          {canReview && <th>Decision</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {activationRequests.map((request) => (
                          <tr key={request.id}>
                            <td>{formatTimestamp(request.requestedAt)}</td>
                            <td>
                              <span
                                className="status-pill tone-neutral"
                                data-testid={`data-source-activation-status-${request.id}`}
                              >
                                {request.status}
                              </span>
                            </td>
                            <td>{request.requestNote ?? "—"}</td>
                            <td>{request.reviewNote ?? "—"}</td>
                            {canReview && (
                              <td>
                                {request.status === "PENDING" ? (
                                  <div className="data-sources-actions">
                                    <button
                                      type="button"
                                      className="primary-button kpi-inspect-btn"
                                      onClick={() =>
                                        void handleReviewRequest(
                                          selectedSource,
                                          request.id,
                                          "APPROVED",
                                        )
                                      }
                                      disabled={busyAction !== null}
                                      data-testid={`data-source-activation-approve-${request.id}`}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      className="secondary-button kpi-inspect-btn"
                                      onClick={() =>
                                        void handleReviewRequest(
                                          selectedSource,
                                          request.id,
                                          "REJECTED",
                                        )
                                      }
                                      disabled={busyAction !== null}
                                      data-testid={`data-source-activation-reject-${request.id}`}
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : (
                                  <span className="detail-label">Reviewed</span>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {canReview && (
                  <div className="data-sources-inline-fields">
                    <div className="form-field">
                      <label htmlFor="ds-review-note">Review Note (optional)</label>
                      <input
                        id="ds-review-note"
                        type="text"
                        maxLength={500}
                        value={reviewNote}
                        onChange={(event) => setReviewNote(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="data-sources-request-block" data-testid="data-source-upload-section">
                <h3>Data Upload &amp; Quality Validation (Demo 07)</h3>
                <p className="detail-label">
                  Upload a CSV dataset to validate RFC 4180 syntax, required columns, and optional
                  duplicate-key uniqueness. Quality outcomes are persisted as IngestionRun and
                  SourceValidationRun records.
                </p>

                {canManage && (
                  <form
                    onSubmit={(event) => void handleUploadCsv(event, selectedSource)}
                    className="data-sources-inline-fields"
                    data-testid="data-source-upload-form"
                  >
                    <div className="form-field">
                      <label htmlFor="ds-csv-file">CSV File</label>
                      <input
                        id="ds-csv-file"
                        type="file"
                        accept=".csv,text/csv"
                        onChange={(event) => void handleCsvFileSelected(event)}
                        disabled={busyAction !== null}
                        data-testid="data-source-csv-file-input"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="ds-upload-required-cols">
                        Required Columns (comma-separated)
                      </label>
                      <input
                        id="ds-upload-required-cols"
                        type="text"
                        placeholder="e.g. id, revenue"
                        value={requiredColumnsInput}
                        onChange={(event) => setRequiredColumnsInput(event.target.value)}
                        disabled={busyAction !== null}
                        data-testid="data-source-required-columns-input"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="ds-upload-dup-key">
                        Duplicate Key Column (optional)
                      </label>
                      <input
                        id="ds-upload-dup-key"
                        type="text"
                        placeholder="e.g. id"
                        value={duplicateKeyColumnInput}
                        onChange={(event) => setDuplicateKeyColumnInput(event.target.value)}
                        disabled={busyAction !== null}
                        data-testid="data-source-duplicate-key-input"
                      />
                    </div>
                    <div className="data-sources-actions">
                      <button
                        type="submit"
                        className="primary-button"
                        disabled={busyAction !== null}
                        data-testid="data-source-upload-submit"
                      >
                        {busyAction === `upload:${selectedSource.id}`
                          ? "Validating…"
                          : "Upload & Validate CSV"}
                      </button>
                    </div>
                  </form>
                )}

                {latestUploadResult && (
                  <div
                    className="detail-card"
                    data-testid="data-source-upload-quality-report"
                  >
                    <h4>
                      Latest Quality Report: {latestUploadResult.fileName} (
                      {latestUploadResult.status})
                    </h4>
                    <p className="detail-label">
                      Total: {latestUploadResult.quality.totalRows} · Accepted:{" "}
                      {latestUploadResult.quality.acceptedRows} · Rejected:{" "}
                      {latestUploadResult.quality.rejectedRows} · Duplicate Keys:{" "}
                      {latestUploadResult.quality.duplicateKeys}
                    </p>
                    {latestUploadResult.quality.issues.length > 0 && (
                      <ul>
                        {latestUploadResult.quality.issues.map((issue, index) => (
                          <li key={index}>{issue}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <h4>Upload Batch History</h4>
                {uploadsLoading && (
                  <p className="detail-label" role="status">
                    Loading upload batches…
                  </p>
                )}
                {!uploadsLoading && uploadBatches.length === 0 && (
                  <p className="detail-label" data-testid="data-source-upload-history-empty">
                    No upload batches recorded for this source.
                  </p>
                )}
                {!uploadsLoading && uploadBatches.length > 0 && (
                  <div className="kpi-table-scroll">
                    <table className="kpi-table" data-testid="data-source-upload-history">
                      <thead>
                        <tr>
                          <th>Uploaded</th>
                          <th>Status</th>
                          <th>Total Rows</th>
                          <th>Accepted</th>
                          <th>Rejected</th>
                          <th>Issues</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadBatches.map((batch) => (
                          <tr key={batch.id}>
                            <td>{formatTimestamp(batch.createdAt)}</td>
                            <td>
                              <span
                                className="status-pill tone-neutral"
                                data-testid={`data-source-upload-status-${batch.id}`}
                              >
                                {batch.status}
                              </span>
                            </td>
                            <td>{batch.quality.totalRows}</td>
                            <td>{batch.quality.acceptedRows}</td>
                            <td>{batch.quality.rejectedRows}</td>
                            <td>
                              {batch.quality.issues.length > 0
                                ? batch.quality.issues.join("; ")
                                : "None"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="data-sources-request-block" data-testid="data-source-mapping-section">
                <h3>Semantic Field Mapping &amp; D-05 Ingest (Demo 08)</h3>
                <p className="detail-label">
                  Discover physical fields, manage organization semantic variables, save and approve
                  1:1 versioned field mappings, and ingest ACTIVE CSV batches for KPI evaluation.
                </p>

                {canManage && (
                  <div className="data-sources-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => void handleDiscoverFields(selectedSource)}
                      disabled={busyAction !== null}
                      data-testid="data-source-discover-fields-btn"
                    >
                      {busyAction === `discover:${selectedSource.id}`
                        ? "Discovering…"
                        : "Discover Fields from CSV"}
                    </button>
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => void handleIngestForKpi(selectedSource)}
                      disabled={
                        busyAction !== null || selectedSource.lifecycleState !== "ACTIVE"
                      }
                      data-testid="data-source-ingest-kpi-btn"
                    >
                      {busyAction === `ingest:${selectedSource.id}`
                        ? "Ingesting…"
                        : "Ingest & Validate for KPI"}
                    </button>
                  </div>
                )}

                {ingestResult && (
                  <div className="detail-card" data-testid="data-source-ingest-result">
                    <h4>KPI Ingest Result</h4>
                    <p className="detail-label">
                      Batch: <code>{ingestResult.batchId}</code> · Overall Status:{" "}
                      <strong>{ingestResult.overallStatus}</strong> · Mapping v
                      {ingestResult.mappingVersion} · Values Emitted: {ingestResult.valuesEmitted}
                    </p>
                  </div>
                )}

                <h4>Physical Fields ({physicalFields.length})</h4>
                {physicalFields.length > 0 && (
                  <div className="kpi-table-scroll">
                    <table className="kpi-table" data-testid="data-source-physical-fields">
                      <thead>
                        <tr>
                          <th>Field Name</th>
                          <th>Physical Type</th>
                          <th>Schema Version</th>
                        </tr>
                      </thead>
                      <tbody>
                        {physicalFields.map((field) => (
                          <tr key={field.id}>
                            <td>{field.fieldName}</td>
                            <td>{field.physicalDataType}</td>
                            <td>v{field.schemaVersion}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {canManage && (
                  <form
                    onSubmit={(event) => void handleCreateSemanticVariable(event)}
                    className="data-sources-inline-fields"
                    data-testid="semantic-variable-form"
                  >
                    <div className="form-field">
                      <label htmlFor="ds-semvar-code">Semantic Code</label>
                      <input
                        id="ds-semvar-code"
                        type="text"
                        placeholder="e.g. GROSS_SALES_LKR"
                        value={semVarCode}
                        onChange={(event) => setSemVarCode(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="ds-semvar-name">Semantic Name</label>
                      <input
                        id="ds-semvar-name"
                        type="text"
                        placeholder="e.g. Gross Sales (LKR)"
                        value={semVarName}
                        onChange={(event) => setSemVarName(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="ds-semvar-type">Data Type</label>
                      <select
                        id="ds-semvar-type"
                        value={semVarDataType}
                        onChange={(event) => setSemVarDataType(event.target.value)}
                        disabled={busyAction !== null}
                      >
                        <option value="DECIMAL">DECIMAL</option>
                        <option value="INTEGER">INTEGER</option>
                        <option value="STRING">STRING</option>
                        <option value="BOOLEAN">BOOLEAN</option>
                        <option value="TIMESTAMP">TIMESTAMP</option>
                      </select>
                    </div>
                    <div className="data-sources-actions">
                      <button type="submit" className="secondary-button" disabled={busyAction !== null}>
                        Create Semantic Variable
                      </button>
                    </div>
                  </form>
                )}

                {canManage && (
                  <form
                    onSubmit={(event) => void handleSaveDraftMapping(event, selectedSource)}
                    className="data-sources-inline-fields"
                    data-testid="field-mapping-form"
                  >
                    <div className="form-field">
                      <label htmlFor="ds-map-physical">Physical Field</label>
                      <input
                        id="ds-map-physical"
                        type="text"
                        placeholder="e.g. gross_sales_lkr"
                        value={mapPhysicalFieldName}
                        onChange={(event) => setMapPhysicalFieldName(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="ds-map-semantic">Semantic Variable Code</label>
                      <input
                        id="ds-map-semantic"
                        type="text"
                        placeholder="e.g. GROSS_SALES_LKR"
                        value={mapSemanticVarCode}
                        onChange={(event) => setMapSemanticVarCode(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="ds-map-multiplier">Multiplier (optional)</label>
                      <input
                        id="ds-map-multiplier"
                        type="text"
                        placeholder="e.g. 1"
                        value={mapMultiplier}
                        onChange={(event) => setMapMultiplier(event.target.value)}
                        disabled={busyAction !== null}
                      />
                    </div>
                    <div className="data-sources-actions">
                      <button
                        type="submit"
                        className="primary-button"
                        disabled={busyAction !== null}
                        data-testid="field-mapping-save-draft"
                      >
                        Save Draft
                      </button>
                    </div>
                  </form>
                )}

                <h4>Mapping Versions ({fieldMappings.length}) · Catalog ({semanticVariables.length} vars)</h4>
                {fieldMappings.length > 0 && (
                  <div className="kpi-table-scroll">
                    <table className="kpi-table" data-testid="data-source-mappings-table">
                      <thead>
                        <tr>
                          <th>Version</th>
                          <th>Physical Field</th>
                          <th>Semantic Variable</th>
                          <th>Status</th>
                          {canManage && <th>Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {fieldMappings.map((mapping) => (
                          <tr key={mapping.id}>
                            <td>v{mapping.version}</td>
                            <td>{mapping.physicalFieldName}</td>
                            <td>{mapping.semanticVariableCode}</td>
                            <td>{mapping.mappingStatus}</td>
                            {canManage && (
                              <td>
                                {mapping.mappingStatus === "DRAFT" ? (
                                  <button
                                    type="button"
                                    className="primary-button kpi-inspect-btn"
                                    onClick={() => void handleApproveMapping(selectedSource, mapping.id)}
                                    disabled={busyAction !== null}
                                    data-testid={`field-mapping-approve-${mapping.id}`}
                                  >
                                    Approve Version
                                  </button>
                                ) : (
                                  <span className="detail-label">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
