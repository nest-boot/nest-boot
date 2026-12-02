import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { resolveRequestPermissions } from "./resolve-request-permissions.util.js";

/**
 * Checks delegation against the shared, credential-limited permission snapshot.
 * @param options - Authentication module configuration.
 * @param scope - Authorization scope to apply.
 * @param requested - Requested grants to validate.
 * @returns Whether every requested permission falls within the grant ceiling.
 * @internal
 */
export function canGrantPermissions(
  options: AuthModuleOptions,
  scope: "user" | "workspace",
  requested: readonly string[],
): boolean {
  const allowed = new Set(resolveRequestPermissions(options)[scope]);
  return requested.every((permission) => allowed.has(permission));
}
