
import type { AIInsightResponse } from "./ai.types";

export function validateAIResponse(
  value: unknown,
): AIInsightResponse {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new Error("AI response must be an object");
  }

  const response = value as Record<string, unknown>;

  if (
    typeof response.summary !== "string" ||
    response.summary.trim().length === 0
  ) {
    throw new Error("AI response has an invalid summary");
  }

  if (
    response.explanation !== undefined &&
    typeof response.explanation !== "string"
  ) {
    throw new Error("AI response has an invalid explanation");
  }

  if (
    response.possibleCauses !== undefined &&
    (!Array.isArray(response.possibleCauses) ||
      !response.possibleCauses.every(
        (cause) => typeof cause === "string",
      ))
  ) {
    throw new Error("AI response has invalid possible causes");
  }

  if (
    !Array.isArray(response.limitations) ||
    !response.limitations.every(
      (limitation) => typeof limitation === "string",
    )
  ) {
    throw new Error("AI response has invalid limitations");
  }

  return {
    summary: response.summary.trim(),
    explanation: response.explanation as string | undefined,
    possibleCauses: response.possibleCauses as string[] | undefined,
    limitations: response.limitations as string[],
  };
}
