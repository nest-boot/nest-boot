import { Injectable } from "@nestjs/common";

import { HealthIndicatorSession } from "../health-indicator-session.js";
import type { AttemptCacheEntry } from "../interfaces/attempt-cache-entry.interface.js";

/**
 * Creates typed health indicator sessions compatible with NestJS Custom Health Indicators
 * (`check(key).up()`, `check(key).down()`, `check(key).degraded()`, and `check(key).attempt()`).
 */
@Injectable()
export class HealthIndicatorService {
  readonly #cache = new Map<string, AttemptCacheEntry>();

  /**
   * Starts a health indicator session for `key`.
   * @param key - Indicator key in the aggregated health check payload.
   * @returns Session for reporting `up` / `down` / `degraded` or running `attempt()`.
   */
  check<const TKey extends string>(key: TKey): HealthIndicatorSession<TKey> {
    return new HealthIndicatorSession(key, this.#cache);
  }
}
