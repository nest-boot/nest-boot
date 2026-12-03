import type { HealthCheckStatus } from "../types/health-check-status.type.js";
import type { HealthIndicatorResult } from "../types/health-indicator-result.type.js";

/** Aggregated response payload returned by `HealthCheckService.check()`. */
export interface HealthCheckResult<
  TDetails extends HealthIndicatorResult = HealthIndicatorResult,
> {
  /** Overall health check status. */
  status: HealthCheckStatus;

  /** Healthy (`up` or `degraded`) indicator entries. */
  info?: Partial<TDetails>;

  /** Unhealthy (`down`) indicator entries. */
  error?: Partial<TDetails>;

  /** Combined map of every executed indicator entry. */
  details: TDetails;
}
