import type { MetricsEndpointOptions } from "../interfaces/metrics-endpoint-options.interface.js";

/**
 * Resolves metrics endpoint routing options.
 * @param options - Optional user-supplied metrics endpoint options.
 * @returns Metrics controller options.
 * @throws {Error} When `path` is invalid.
 */
export function resolveMetricsOptions(
  options: MetricsEndpointOptions = {},
): MetricsEndpointOptions {
  const { path } = options;

  if (
    path !== undefined &&
    (typeof path !== "string" || !path.trim() || path.trim() !== path)
  ) {
    throw new Error("Metrics path must be a non-empty trimmed string");
  }
  return options;
}
