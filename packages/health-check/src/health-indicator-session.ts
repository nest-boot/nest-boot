import { HealthCheckAttempt } from "./health-check-attempt.js";
import type { AttemptCacheEntry } from "./interfaces/attempt-cache-entry.interface.js";
import type { HealthIndicatorResult } from "./types/health-indicator-result.type.js";
import type { HealthIndicatorStatus } from "./types/health-indicator-status.type.js";

type NonArrayObject<TData> = TData extends
  | readonly unknown[]
  | ((...args: never[]) => unknown)
  ? never
  : TData;

type WithoutReservedStatus<TData extends object> = NonArrayObject<TData> & {
  [TKey in keyof TData]: TKey extends "status" ? never : TData[TKey];
};

/**
 * Per-key indicator session returned by `HealthIndicatorService.check(key)`
 * supporting NestJS `up()` / `down()` / `degraded()` and fluent `attempt()`.
 */
export class HealthIndicatorSession<TKey extends Readonly<string> = string> {
  readonly #key: TKey;
  readonly #cache: Map<string, AttemptCacheEntry>;

  /**
   * Creates an indicator session bound to `key`.
   * @param key - Indicator key in the health check response.
   * @param cache - Shared attempt cache map from `HealthIndicatorService`.
   */
  constructor(key: TKey, cache = new Map<string, AttemptCacheEntry>()) {
    this.#key = key;
    this.#cache = cache;
  }

  /**
   * Marks the indicator as `up` with optional metadata or message.
   * @param data - Optional additional fields (excluding `status`) or message string.
   * @returns Health indicator result with status `up`.
   */
  up(): HealthIndicatorResult<TKey, "up">;
  up<TData extends object>(
    data: TData & WithoutReservedStatus<TData>,
  ): HealthIndicatorResult<TKey, "up", TData>;
  up<TMessage extends string>(
    data: TMessage,
  ): HealthIndicatorResult<TKey, "up", { message: TMessage }>;
  up(data?: object | string): HealthIndicatorResult<TKey, "up"> {
    return this.#compose("up", data);
  }

  /**
   * Marks the indicator as `down` with optional metadata or failure message.
   * @param data - Optional additional fields (excluding `status`) or message string.
   * @returns Health indicator result with status `down`.
   */
  down(): HealthIndicatorResult<TKey, "down">;
  down<TData extends object>(
    data: TData & WithoutReservedStatus<TData>,
  ): HealthIndicatorResult<TKey, "down", TData>;
  down<TMessage extends string>(
    data: TMessage,
  ): HealthIndicatorResult<TKey, "down", { message: TMessage }>;
  down(data?: object | string): HealthIndicatorResult<TKey, "down"> {
    return this.#compose("down", data);
  }

  /**
   * Marks the indicator as `degraded` (impairment without failing HTTP 200 readiness).
   * @param data - Optional additional fields (excluding `status`) or message string.
   * @returns Health indicator result with status `degraded`.
   */
  degraded(): HealthIndicatorResult<TKey, "degraded">;
  degraded<TData extends object>(
    data: TData & WithoutReservedStatus<TData>,
  ): HealthIndicatorResult<TKey, "degraded", TData>;
  degraded<TMessage extends string>(
    data: TMessage,
  ): HealthIndicatorResult<TKey, "degraded", { message: TMessage }>;
  degraded(data?: object | string): HealthIndicatorResult<TKey, "degraded"> {
    return this.#compose("degraded", data);
  }

  /**
   * Executes `fn` and marks the indicator `up` when it resolves or `down` when it throws.
   * @param fn - Probe callback receiving a timeout/cleanup `AbortSignal`.
   * @returns Fluent `HealthCheckAttempt` builder (also directly awaitable).
   */
  attempt<TResult>(
    fn: (options: { signal: AbortSignal }) => TResult,
  ): HealthCheckAttempt<TKey, Awaited<TResult>> {
    return new HealthCheckAttempt<TKey, Awaited<TResult>>(
      this.#key,
      fn,
      this.#cache,
    );
  }

  #compose<TStatus extends HealthIndicatorStatus>(
    status: TStatus,
    data?: object | string,
  ): HealthIndicatorResult<TKey, TStatus> {
    let additionalData: Record<string, unknown> = {};
    if (typeof data === "string") {
      additionalData = { message: data };
    } else if (
      typeof data === "object" &&
      data !== null &&
      !Array.isArray(data)
    ) {
      additionalData = data as Record<string, unknown>;
    }

    if (Object.hasOwn(additionalData, "status")) {
      throw new Error(
        '"status" is a reserved key and cannot be used in additional data',
      );
    }

    return Object.fromEntries([
      [this.#key, { ...additionalData, status }],
    ]) as HealthIndicatorResult<TKey, TStatus>;
  }
}
