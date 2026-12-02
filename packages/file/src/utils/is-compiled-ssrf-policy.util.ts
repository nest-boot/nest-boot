import type { CompiledSsrfPolicy } from "../interfaces/compiled-ssrf-policy.interface.js";
import type { FileSsrfOptions } from "../interfaces/file-ssrf-options.interface.js";

/**
 * Type guard distinguishing a precompiled SSRF policy from raw options.
 * @param value - Candidate SSRF option value.
 * @returns True when `value` is a {@link CompiledSsrfPolicy}.
 */
export function isCompiledSsrfPolicy(
  value: FileSsrfOptions | CompiledSsrfPolicy | undefined,
): value is CompiledSsrfPolicy {
  return (
    typeof value === "object" &&
    value !== null &&
    "isAllowedHost" in value &&
    typeof value.isAllowedHost === "function"
  );
}
