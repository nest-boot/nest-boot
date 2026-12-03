import { Injectable, Optional } from "@nestjs/common";

import type { HealthIndicatorFunction } from "./types/health-indicator-function.type.js";

/** Collects health indicators registered by application modules. */
@Injectable()
export class HealthCheckRegistry {
  /** Whether health check registration and endpoint execution are active. */
  readonly enabled: boolean;

  #healthIndicators: HealthIndicatorFunction[] = [];

  /**
   * Creates a health check registry.
   * @param enabled - Whether registered indicators should be retained and executed
   */
  constructor(@Optional() enabled?: boolean) {
    this.enabled = enabled ?? true;
  }

  /**
   * Registered indicators, in registration order.
   * @returns Health indicators registered with this registry.
   */
  get healthIndicators(): HealthIndicatorFunction[] {
    return this.#healthIndicators;
  }

  /**
   * Appends health indicators to the shared registry when health checks are enabled.
   * @param healthIndicators - Checks to execute on each health check request
   */
  register(...healthIndicators: HealthIndicatorFunction[]): void {
    if (!this.enabled) {
      return;
    }
    this.#healthIndicators.push(...healthIndicators);
  }
}
