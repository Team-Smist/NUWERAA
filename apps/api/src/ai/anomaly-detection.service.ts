import { BadRequestException, Injectable } from "@nestjs/common";
import { ANOMALY_DETECTION_POLICY } from "@nuweraa/shared";

export const ANOMALY_VERDICTS = [
  "INSUFFICIENT_HISTORY",
  "ZERO_VARIANCE",
  "NORMAL",
  "ANOMALY_CUE",
] as const;
export type AnomalyVerdict = (typeof ANOMALY_VERDICTS)[number];

/** Gaussian consistency constant for Modified Z-score (`0.6745 * |x - median| / MAD`). */
export const MODIFIED_Z_SCORE_CONSTANT = 0.6745 as const;

export interface EvaluateAnomalyObservationInput {
  readonly priorObservations: readonly number[];
  readonly currentObservation: number;
  /**
   * Optional rolling window length over `priorObservations`.
   * Must be >= 20 (`ANOMALY_DETECTION_POLICY.minimumPriorObservations`) when specified.
   */
  readonly rollingWindowSize?: number;
}

export interface AnomalyEvaluationResultDto {
  readonly verdict: AnomalyVerdict;
  readonly isAnomalyCue: boolean;
  readonly advisoryOnly: true;
  readonly method: typeof ANOMALY_DETECTION_POLICY.method;
  readonly currentObservation: number;
  readonly priorObservationCount: number;
  readonly minimumPriorObservations: number;
  readonly threshold: number;
  readonly rollingMedian: number | null;
  readonly mad: number | null;
  readonly modifiedZScore: number | null;
}

export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) {
    throw new BadRequestException("Cannot compute median of an empty sequence.");
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * `D-048` Deterministic Anomaly-Cue Engine:
 * - Rolling median + Median Absolute Deviation (`MAD`) over numerical KPI time series.
 * - Requires at least 20 prior observations, strictly excluding the current observation
 *   from its own reference window.
 * - Modified Z-score threshold `3.5` (`0.6745 * |x - median| / MAD >= 3.5`).
 * - Strictly advisory (`advisoryOnly: true`): never mutates KPI status, target, breach, or alert state.
 */
@Injectable()
export class AnomalyDetectionService {
  evaluateObservation(
    input: EvaluateAnomalyObservationInput,
  ): AnomalyEvaluationResultDto {
    const { priorObservations, currentObservation, rollingWindowSize } = input;

    if (
      typeof currentObservation !== "number" ||
      !Number.isFinite(currentObservation)
    ) {
      throw new BadRequestException(
        "currentObservation must be a finite numerical value.",
      );
    }

    if (!Array.isArray(priorObservations)) {
      throw new BadRequestException(
        "priorObservations must be an array of finite numerical values.",
      );
    }

    for (let i = 0; i < priorObservations.length; i += 1) {
      if (
        typeof priorObservations[i] !== "number" ||
        !Number.isFinite(priorObservations[i])
      ) {
        throw new BadRequestException(
          `priorObservations[${i}] must be a finite numerical value.`,
        );
      }
    }

    if (rollingWindowSize !== undefined) {
      if (
        !Number.isInteger(rollingWindowSize) ||
        rollingWindowSize < ANOMALY_DETECTION_POLICY.minimumPriorObservations
      ) {
        throw new BadRequestException(
          `rollingWindowSize must be an integer >= ${ANOMALY_DETECTION_POLICY.minimumPriorObservations}.`,
        );
      }
    }

    const referenceWindow =
      rollingWindowSize !== undefined
        ? priorObservations.slice(-rollingWindowSize)
        : [...priorObservations];

    if (
      referenceWindow.length < ANOMALY_DETECTION_POLICY.minimumPriorObservations
    ) {
      return {
        verdict: "INSUFFICIENT_HISTORY",
        isAnomalyCue: false,
        advisoryOnly: true,
        method: ANOMALY_DETECTION_POLICY.method,
        currentObservation,
        priorObservationCount: referenceWindow.length,
        minimumPriorObservations:
          ANOMALY_DETECTION_POLICY.minimumPriorObservations,
        threshold: ANOMALY_DETECTION_POLICY.modifiedZScoreThreshold,
        rollingMedian: null,
        mad: null,
        modifiedZScore: null,
      };
    }

    const rollingMedian = computeMedian(referenceWindow);
    const absoluteDeviations = referenceWindow.map((value) =>
      Math.abs(value - rollingMedian),
    );
    const mad = computeMedian(absoluteDeviations);

    if (!Number.isFinite(mad) || mad === 0) {
      return {
        verdict: "ZERO_VARIANCE",
        isAnomalyCue: false,
        advisoryOnly: true,
        method: ANOMALY_DETECTION_POLICY.method,
        currentObservation,
        priorObservationCount: referenceWindow.length,
        minimumPriorObservations:
          ANOMALY_DETECTION_POLICY.minimumPriorObservations,
        threshold: ANOMALY_DETECTION_POLICY.modifiedZScoreThreshold,
        rollingMedian,
        mad: 0,
        modifiedZScore: null,
      };
    }

    const modifiedZScore =
      (MODIFIED_Z_SCORE_CONSTANT *
        Math.abs(currentObservation - rollingMedian)) /
      mad;
    const isAnomalyCue =
      modifiedZScore >= ANOMALY_DETECTION_POLICY.modifiedZScoreThreshold;

    return {
      verdict: isAnomalyCue ? "ANOMALY_CUE" : "NORMAL",
      isAnomalyCue,
      advisoryOnly: true,
      method: ANOMALY_DETECTION_POLICY.method,
      currentObservation,
      priorObservationCount: referenceWindow.length,
      minimumPriorObservations:
        ANOMALY_DETECTION_POLICY.minimumPriorObservations,
      threshold: ANOMALY_DETECTION_POLICY.modifiedZScoreThreshold,
      rollingMedian,
      mad,
      modifiedZScore,
    };
  }

  /**
   * Evaluates a chronologically ordered numerical time series `[...prior, current]`,
   * strictly excluding the final (`current`) observation from its own reference window (`D-048`).
   */
  evaluateTimeSeries(
    chronologicalObservations: readonly number[],
    options?: { readonly rollingWindowSize?: number },
  ): AnomalyEvaluationResultDto {
    if (
      !Array.isArray(chronologicalObservations) ||
      chronologicalObservations.length === 0
    ) {
      throw new BadRequestException(
        "chronologicalObservations must contain at least one current observation.",
      );
    }
    const currentObservation =
      chronologicalObservations[chronologicalObservations.length - 1];
    const priorObservations = chronologicalObservations.slice(0, -1);

    return this.evaluateObservation({
      priorObservations,
      currentObservation,
      rollingWindowSize: options?.rollingWindowSize,
    });
  }
}
