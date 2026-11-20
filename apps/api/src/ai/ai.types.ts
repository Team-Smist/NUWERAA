
export type AIInsightRequest = {
  organizationId: string;
  requestedByUserId?: string;
  insightType:
    | "DASHBOARD_SUMMARY"
    | "KPI_EXPLANATION"
    | "ROOT_CAUSE_HYPOTHESIS"
    | "ANOMALY_EXPLANATION";
  context: {
    question: string;
    relevantData: Record<string, unknown>;
  };
};

export type AIInsightResponse = {
  summary: string;
  explanation?: string;
  possibleCauses?: string[];
  limitations: string[];
};

export type AIProviderResult = {
  provider: string;
  model: string;
  promptVersion: string;
  output: AIInsightResponse;
};

export type AIErrorCode =
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_TIMEOUT"
  | "INVALID_RESPONSE"
  | "UNAUTHORIZED"
  | "REQUEST_FAILED";
