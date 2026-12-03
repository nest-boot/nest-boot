import type { HealthIndicatorStatus } from "./health-indicator-status.type.js";

/** Result map keyed by indicator name containing its status and optional metadata. */
export type HealthIndicatorResult<
  TKey extends string = string,
  TStatus extends HealthIndicatorStatus = HealthIndicatorStatus,
  TData extends object = Record<string, unknown>,
> = Record<TKey, { status: TStatus } & { [K in keyof TData]: TData[K] }>;
