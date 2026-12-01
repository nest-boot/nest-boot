import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { assertPermissionCeiling } from "./assert-permission-ceiling.util.js";
import { resolveRequestPermissions } from "./resolve-request-permissions.util.js";

/**
 * Rejects delegation outside the caller's effective permission source.
 * @param options - Authentication module configuration.
 * @param scope - Authorization scope to apply.
 * @param requested - Requested grants to validate.
 * @internal
 */
export function assertCanGrantPermissions(
  options: AuthModuleOptions,
  scope: "user" | "workspace",
  requested: readonly string[],
): void {
  assertPermissionCeiling(
    requested,
    resolveRequestPermissions(options)[scope],
    `${scope === "user" ? "User" : "Workspace"} permissions exceed issuer permissions`,
  );
}
