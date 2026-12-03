import { Public } from "@nest-boot/common";

import type { HealthCheckModuleOptions } from "../interfaces/health-check-module-options.interface.js";
import type { ResolvedHealthCheckOptions } from "../types/resolved-health-check-options.type.js";

/**
 * Resolves health check endpoint routing, enablement, and decorator options with defaults.
 * @param options - Optional user-supplied health check module options.
 * @returns Validated health check controller options.
 */
export function resolveHealthCheckOptions(
  options: HealthCheckModuleOptions = {},
): ResolvedHealthCheckOptions {
  const { enabled = true, path = "/health", decorators = [Public()] } = options;

  if (typeof enabled !== "boolean") {
    throw new Error("Health check enabled option must be a boolean");
  }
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

  return { enabled, path, decorators };
}
