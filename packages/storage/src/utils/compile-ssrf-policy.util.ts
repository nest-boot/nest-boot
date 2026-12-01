import picomatch from "picomatch";

import type { CompiledSsrfPolicy } from "../interfaces/compiled-ssrf-policy.interface.js";
import type { StorageSsrfOptions } from "../interfaces/storage-ssrf-options.interface.js";

/**
 * Compiles and validates SSRF protection options into a reusable matcher.
 * @param ssrf - Optional SSRF module configuration.
 * @returns Precompiled SSRF policy.
 */
export function compileSsrfPolicy(
  ssrf: StorageSsrfOptions = {},
): CompiledSsrfPolicy {
  const enabled = ssrf.enabled ?? true;
  const rawHosts = ssrf.allowedHosts ?? [];
  const normalizedHosts = rawHosts.map((entry) => {
    const trimmed = typeof entry === "string" ? entry.trim().toLowerCase() : "";
    const unbracketed =
      trimmed.startsWith("[") && trimmed.endsWith("]")
        ? trimmed.slice(1, -1)
        : trimmed;
    if (!unbracketed || unbracketed.includes("/")) {
      throw new Error(
        "Storage SSRF allowedHosts entries must be non-empty host or IP patterns",
      );
    }
    if (unbracketed.startsWith("!")) {
      throw new Error(
        "Storage SSRF allowedHosts entries must not use negation",
      );
    }
    return unbracketed;
  });

  const matcher =
    normalizedHosts.length > 0
      ? picomatch(normalizedHosts, { nocase: true, nonegate: true })
      : undefined;

  return {
    enabled,
    isAllowedHost: (bareHostname: string) =>
      matcher ? matcher(bareHostname.toLowerCase()) : false,
  };
}
