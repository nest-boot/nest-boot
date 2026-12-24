import fs from "node:fs";

import {
  type BeforeApplicationShutdown,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";

import { HealthCheckRegistry } from "../health-check.registry.js";
import type { HealthCheckResult } from "../interfaces/health-check-result.interface.js";
import type { HealthCheckStatus } from "../types/health-check-status.type.js";
import type { HealthIndicatorFunction } from "../types/health-indicator-function.type.js";
import type { HealthIndicatorResult } from "../types/health-indicator-result.type.js";
import type { HealthIndicatorStatus } from "../types/health-indicator-status.type.js";

const STATUS_SEVERITY: Record<HealthIndicatorStatus, number> = {
  up: 0,
  degraded: 1,
  down: 2,
};

/** Executes registered or supplied health indicators and aggregates their results. */
@Injectable()
export class HealthCheckService implements BeforeApplicationShutdown {
  readonly #logger = new Logger(HealthCheckService.name);
  readonly #version = readApplicationVersion();
  #isShuttingDown = false;

  /**
   * Creates the application health check service.
   * @param healthCheckRegistry - Optional shared registry of application checks
   */
  constructor(
    @Optional() private readonly healthCheckRegistry?: HealthCheckRegistry,
  ) {}

  /** Marks the application as shutting down so subsequent probes return HTTP 503. */
  beforeApplicationShutdown(): void {
    this.#isShuttingDown = true;
  }

  /**
   * Runs `healthIndicators` (defaulting to the shared `HealthCheckRegistry`) and returns the aggregated result.
   * @param healthIndicators - Indicator callbacks to execute
   * @returns Aggregated health check result; unhealthy or shutting-down states throw `ServiceUnavailableException`
   */
  async check(
    healthIndicators: HealthIndicatorFunction[] = this.healthCheckRegistry
      ?.healthIndicators ?? [],
  ): Promise<HealthCheckResult> {
    const detailMap = new Map<string, HealthIndicatorResult[string]>();
    let hasDegraded = false;
    let hasError = false;

    const settled = await Promise.allSettled(
      healthIndicators.map(async (indicator) =>
        typeof indicator === "function" ? await indicator() : await indicator,
      ),
    );

    for (const entry of settled) {
      if (entry.status === "rejected") {
        throw entry.reason;
      }
      for (const [key, value] of Object.entries(entry.value)) {
        const existing = detailMap.get(key);
        if (
          !existing ||
          STATUS_SEVERITY[value.status] >= STATUS_SEVERITY[existing.status]
        ) {
          detailMap.set(key, value);
        }
      }
    }

    const infoEntries: [string, HealthIndicatorResult[string]][] = [];
    const errorEntries: [string, HealthIndicatorResult[string]][] = [];
    for (const [key, value] of detailMap) {
      if (value.status === "down") {
        errorEntries.push([key, value]);
        hasError = true;
      } else {
        infoEntries.push([key, value]);
        if (value.status === "degraded") {
          hasDegraded = true;
        }
      }
    }

    const info: HealthIndicatorResult = Object.fromEntries(infoEntries);
    const error: HealthIndicatorResult = Object.fromEntries(errorEntries);
    const details: HealthIndicatorResult = Object.fromEntries(detailMap);

    const status: HealthCheckStatus = this.#isShuttingDown
      ? "shutting_down"
      : hasError
        ? "error"
        : hasDegraded
          ? "degraded"
          : "ok";

    const result: HealthCheckResult = {
      status,
      ...(this.#version && { version: this.#version }),
      info,
      error,
      details,
    };

    if (status === "error") {
      this.#logger.error(`Health Check has failed! ${JSON.stringify(details)}`);
      throw new ServiceUnavailableException(result);
    }

    if (status === "shutting_down") {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }
}

/**
 * Reads optional application metadata once per service instance.
 * @returns The application version, or undefined when unavailable.
 */
function readApplicationVersion(): string | undefined {
  try {
    const manifest = JSON.parse(fs.readFileSync("package.json", "utf8")) as {
      version?: unknown;
    } | null;
    const version = manifest?.version;
    return typeof version === "string" && version.trim()
      ? version.trim()
      : undefined;
  } catch {
    // Deployments can omit package.json without affecting probe health.
    return undefined;
  }
}
