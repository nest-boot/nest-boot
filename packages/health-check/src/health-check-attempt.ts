import { Logger } from "@nestjs/common";

import type { AttemptCacheEntry } from "./interfaces/attempt-cache-entry.interface.js";
import type { HealthIndicatorResult } from "./types/health-indicator-result.type.js";
import type { HealthIndicatorStatus } from "./types/health-indicator-status.type.js";
import { parseDurationMs } from "./utils/parse-duration-ms.util.js";
import { runWithTimeout } from "./utils/run-with-timeout.util.js";

const RESERVED_KEYS = ["status", "responseTime", "cachedResponse"] as const;

type NonFunctionObject<TData> = TData extends
  | readonly unknown[]
  | ((...args: never[]) => unknown)
  ? never
  : TData;

/**
 * Fluent builder that executes a health indicator check with optional timeout,
 * caching, degradation thresholds, and structured metadata.
 */
export class HealthCheckAttempt<
  TKey extends string = string,
  TResult = unknown,
> implements PromiseLike<HealthIndicatorResult<TKey>> {
  readonly [Symbol.toStringTag] = "HealthCheckAttempt";

  readonly #logger = new Logger("HealthIndicatorService");
  readonly #key: TKey;
  readonly #fn: (options: { signal: AbortSignal }) => unknown;
  readonly #cache: Map<string, AttemptCacheEntry>;
  #timeoutMs?: number;
  #cacheTtlMs?: number;
  #degradedAfterMs?: number;
  #degradeFailure = false;
  #staticData: Record<string, unknown> = {};
  #successDataFns?: ((result: unknown) => object | PromiseLike<object>)[];
  #failureDataFns: ((error: unknown) => object | PromiseLike<object>)[] = [];

  /**
   * Creates a health check attempt builder.
   * @param key - Indicator key in the returned health result object.
   * @param fn - Probe callback receiving a timeout/cleanup `AbortSignal`.
   * @param cache - Shared per-service TTL cache map.
   */
  constructor(
    key: TKey,
    fn: (options: { signal: AbortSignal }) => unknown,
    cache = new Map<string, AttemptCacheEntry>(),
  ) {
    this.#key = key;
    this.#fn = fn;
    this.#cache = cache;
  }

  /**
   * Bounds the probe duration, marking the indicator `down` if exceeded.
   * @param timeout - Timeout in milliseconds or unit string such as `"1s"`.
   * @returns This attempt builder for chaining.
   */
  withTimeout(timeout: number | string): this {
    this.#timeoutMs = parseDurationMs(timeout, "Timeout", true);
    return this;
  }

  /**
   * Caches settled probe outcomes for `ttl` and shares in-flight runs per key.
   * @param ttl - Cache TTL in milliseconds or unit string such as `"15s"`.
   * @returns This attempt builder for chaining.
   */
  cacheFor(ttl: number | string): this {
    this.#cacheTtlMs = parseDurationMs(ttl, "Cache TTL", false);
    return this;
  }

  /**
   * Marks a successful probe as `degraded` when `responseTime` reaches `threshold`.
   * @param threshold - Latency threshold in milliseconds or unit string such as `"300ms"`.
   * @returns This attempt builder for chaining.
   */
  degradedAfter(threshold: number | string): this {
    this.#degradedAfterMs = parseDurationMs(
      threshold,
      "Degraded threshold",
      true,
    );
    return this;
  }

  /**
   * Marks failed or timed-out probes as `degraded` instead of `down`.
   * @returns This attempt builder for chaining.
   */
  degradedOnFailure(): this {
    this.#degradeFailure = true;
    return this;
  }

  /**
   * Attaches static metadata included in both healthy and failed results.
   * @param data - Static key-value metadata (excluding reserved keys).
   * @returns This attempt builder for chaining.
   */
  withData<TData extends object>(data: TData & NonFunctionObject<TData>): this {
    this.#staticData = {
      ...this.#staticData,
      ...this.#sanitizeData(data),
    };
    return this;
  }

  /**
   * Attaches metadata computed when the probe succeeds.
   * @param data - Static object or mapper receiving the probe return value.
   * @returns This attempt builder for chaining.
   */
  withSuccessData<TData extends object = Record<string, unknown>>(
    data:
      | (TData & NonFunctionObject<TData>)
      | ((result: TResult) => TData | PromiseLike<TData>),
  ): this {
    const fn =
      typeof data === "function"
        ? (result: unknown) =>
            (data as (value: TResult) => object | PromiseLike<object>)(
              result as TResult,
            )
        : () => data;
    this.#successDataFns = [...(this.#successDataFns ?? []), fn];
    return this;
  }

  /**
   * Attaches metadata computed when the probe throws or times out.
   * @param data - Static object or mapper receiving the thrown error.
   * @returns This attempt builder for chaining.
   */
  withFailureData<TData extends object = Record<string, unknown>>(
    data:
      | (TData & NonFunctionObject<TData>)
      | ((error: unknown) => TData | PromiseLike<TData>),
  ): this {
    const fn =
      typeof data === "function"
        ? (data as (error: unknown) => object | PromiseLike<object>)
        : () => data;
    this.#failureDataFns = [...this.#failureDataFns, fn];
    return this;
  }

  /**
   * Executes the configured probe (or returns a fresh cached outcome).
   * @returns Single-entry health indicator result keyed by the configured indicator name.
   */
  async execute(): Promise<HealthIndicatorResult<TKey>> {
    if (this.#cacheTtlMs === undefined) {
      return this.#toResult(await this.#run());
    }

    const now = Date.now();
    const existing = this.#cache.get(this.#key);
    if (existing && (!existing.settled || existing.expiresAt > now)) {
      const cached = existing.settled;
      return this.#toResult(await existing.promise, cached);
    }

    for (const [key, candidate] of this.#cache) {
      if (candidate.settled && candidate.expiresAt <= now) {
        this.#cache.delete(key);
      }
    }

    const ttlMs = this.#cacheTtlMs;
    const entry: AttemptCacheEntry = {
      promise: this.#run(),
      expiresAt: now + ttlMs,
      settled: false,
    };
    this.#cache.set(this.#key, entry);
    const value = await entry.promise;
    entry.expiresAt = Date.now() + ttlMs;
    entry.settled = true;
    if (ttlMs === 0 && this.#cache.get(this.#key) === entry) {
      this.#cache.delete(this.#key);
    }
    return this.#toResult(value, false);
  }

  /**
   * Attaches fulfillment and rejection callbacks so the attempt can be awaited directly.
   * @param onfulfilled - Fulfillment handler.
   * @param onrejected - Rejection handler.
   * @returns Chained promise.
   */
  then<TResult1 = HealthIndicatorResult<TKey>, TResult2 = never>(
    onfulfilled?:
      | ((
          value: HealthIndicatorResult<TKey>,
        ) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  /**
   * Attaches a rejection callback to the executed attempt promise.
   * @param onrejected - Rejection handler.
   * @returns Chained promise.
   */
  catch<TResult2 = never>(
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<HealthIndicatorResult<TKey> | TResult2> {
    return this.execute().catch(onrejected);
  }

  /**
   * Attaches a settlement callback to the executed attempt promise.
   * @param onfinally - Settlement handler.
   * @returns Chained promise.
   */
  finally(
    onfinally?: (() => void) | null,
  ): Promise<HealthIndicatorResult<TKey>> {
    return this.execute().finally(onfinally);
  }

  async #run(): Promise<{
    status: "up" | "down";
    data: Record<string, unknown>;
    responseTime: number;
  }> {
    const start = performance.now();
    try {
      const data = await runWithTimeout(this.#timeoutMs, async (signal) => {
        const raw = (await this.#fn({ signal })) as Awaited<TResult>;
        return await this.#resolveSuccessData(raw);
      });
      return {
        status: "up",
        data,
        responseTime: Math.round(performance.now() - start),
      };
    } catch (error) {
      const failureData = await this.#resolveFailureData(error, start);
      const sanitizedMessage =
        typeof failureData.message === "string" &&
        failureData.message.length > 0
          ? failureData.message
          : Object.keys(failureData).length > 0
            ? JSON.stringify(failureData)
            : undefined;
      this.#logger.warn(
        sanitizedMessage
          ? `Health indicator "${this.#key}" check failed: ${sanitizedMessage}`
          : `Health indicator "${this.#key}" check failed`,
      );
      return {
        status: "down",
        data: failureData,
        responseTime: Math.round(performance.now() - start),
      };
    }
  }

  async #resolveSuccessData(raw: unknown): Promise<Record<string, unknown>> {
    if (!this.#successDataFns) {
      return {};
    }
    let merged: Record<string, unknown> = {};
    for (const fn of this.#successDataFns) {
      const value = await fn(raw);
      merged = { ...merged, ...this.#sanitizeData(value) };
    }
    return merged;
  }

  async #resolveFailureData(
    error: unknown,
    start: number,
  ): Promise<Record<string, unknown>> {
    let merged: Record<string, unknown> = {};
    for (const fn of this.#failureDataFns) {
      let remainingMs: number | undefined;
      if (this.#timeoutMs !== undefined) {
        const elapsedMs = performance.now() - start;
        remainingMs = Math.max(0, Math.floor(this.#timeoutMs - elapsedMs));
      }
      try {
        const value = await runWithTimeout(remainingMs, () => fn(error));
        merged = { ...merged, ...this.#sanitizeData(value) };
      } catch {
        // Ignore secondary failure-data mapper errors so the primary failure is preserved.
      }
    }
    return merged;
  }

  #sanitizeData(value: unknown): Record<string, unknown> {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }
    const reserved: readonly string[] = RESERVED_KEYS;
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).filter(
        ([key]) => !reserved.includes(key),
      ),
    );
  }

  #toStatus(outcome: {
    status: "up" | "down";
    responseTime: number;
  }): HealthIndicatorStatus {
    const failed = outcome.status === "down";
    if (failed && this.#degradeFailure) {
      return "degraded";
    }
    if (failed) {
      return "down";
    }
    if (
      this.#degradedAfterMs !== undefined &&
      outcome.responseTime >= this.#degradedAfterMs
    ) {
      return "degraded";
    }
    return "up";
  }

  #toResult(
    outcome: {
      status: "up" | "down";
      data: Record<string, unknown>;
      responseTime: number;
    },
    cachedResponse = false,
  ): HealthIndicatorResult<TKey> {
    const rawDetail: Record<string, unknown> = {
      ...this.#staticData,
      ...outcome.data,
      responseTime: outcome.responseTime,
      ...(cachedResponse ? { cachedResponse: true } : {}),
      status: this.#toStatus(outcome),
    };
    const detail = Object.fromEntries(
      Object.entries(rawDetail).filter(([, value]) => value !== undefined),
    ) as { status: HealthIndicatorStatus } & Record<string, unknown>;

    return Object.fromEntries([
      [this.#key, detail],
    ]) as HealthIndicatorResult<TKey>;
  }
}
