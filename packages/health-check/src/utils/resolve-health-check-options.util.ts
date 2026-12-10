import { Public } from "@nest-boot/common";

import type { HealthCheckModuleOptions } from "../interfaces/health-check-module-options.interface.js";
import type { ResolvedHealthCheckOptions } from "../types/resolved-health-check-options.type.js";

/**
 * Resolves health check endpoint routing and decorator options with defaults.
 * @param options - Optional user-supplied health check module options.
 * @returns Validated health check controller options.
 * @throws {Error} When `path` or `decorators` is invalid.
 */
export function resolveHealthCheckOptions(
  options: HealthCheckModuleOptions = {},
): ResolvedHealthCheckOptions {
  const { path = "/health", decorators = [Public()] } = options;

  if (typeof path !== "string" || !path.trim() || path.trim() !== path) {
    throw new Error("Health check path must be a non-empty trimmed string");
  }
  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Health check decorators must be an array of class decorators",
    );
  }

  return { path, decorators };
}
