import type { HealthCheckAttempt } from "../health-check-attempt.js";
import type { HealthIndicatorResult } from "./health-indicator-result.type.js";

/** Synchronous, asynchronous, or attempt-based health indicator callback. */
export type HealthIndicatorFunction =
  | (() => PromiseLike<HealthIndicatorResult> | HealthIndicatorResult)
  | HealthCheckAttempt;
