import type { CostThrottleStatus } from "./cost-throttle-status.interface.js";

/** Response containing query cost and throttle status information. */
export interface CostResponse {
  /** The estimated cost of the query before execution. */
  requestedQueryCost: number;
  /** The actual cost of the query after execution. */
  actualQueryCost: number;
  /** Current throttle status, if rate limiting is active. */
  throttleStatus?: CostThrottleStatus;
}
