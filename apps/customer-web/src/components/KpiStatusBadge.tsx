import type { JSX } from "react";
import type {
  KpiCalculationOutcomeCode,
  KpiStatusCodeValue,
} from "@nuweraa/shared";

interface BadgeSpec {
  readonly label: string;
  readonly className: string;
  readonly title: string;
}

function resolveBadgeSpec(
  statusCode: KpiStatusCodeValue,
  calculationOutcome?: KpiCalculationOutcomeCode,
): BadgeSpec {
  if (calculationOutcome === "PROCESSING_ERROR") {
    return {
      label: "Processing Error",
      className: "kpi-badge kpi-badge-processing-error",
      title:
        "Deterministic calculation error (not classified as poor business performance).",
    };
  }

  switch (statusCode) {
    case "ON_TRACK":
      return {
        label: "On Track",
        className: "kpi-badge kpi-badge-on-track",
        title: "Valid observation satisfies the configured effective-dated target.",
      };
    case "WARNING":
      return {
        label: "Warning",
        className: "kpi-badge kpi-badge-warning",
        title: "Valid observation crossed the warning threshold boundary.",
      };
    case "CRITICAL":
      return {
        label: "Critical",
        className: "kpi-badge kpi-badge-critical",
        title: "Valid observation crossed the critical threshold boundary.",
      };
    case "STALE":
      return {
        label: "Stale Input (STALE)",
        className: "kpi-badge kpi-badge-stale",
        title:
          "Input batch exceeded the configured freshness window; not poor performance.",
      };
    case "NO_DATA":
    default:
      return {
        label: "No Data (NO_DATA)",
        className: "kpi-badge kpi-badge-no-data",
        title:
          "No accepted usable observation input exists for this period; not fabricated as 0.",
      };
  }
}

export function KpiStatusBadge({
  statusCode,
  calculationOutcome,
}: {
  readonly statusCode: KpiStatusCodeValue;
  readonly calculationOutcome?: KpiCalculationOutcomeCode;
}): JSX.Element {
  const spec = resolveBadgeSpec(statusCode, calculationOutcome);
  return (
    <span
      className={spec.className}
      title={spec.title}
      data-testid={`kpi-status-badge-${calculationOutcome === "PROCESSING_ERROR" ? "PROCESSING_ERROR" : statusCode}`}
    >
      <span className="kpi-badge-dot" aria-hidden="true" />
      {spec.label}
    </span>
  );
}
