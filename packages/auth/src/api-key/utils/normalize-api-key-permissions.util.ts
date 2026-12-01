import { assertPermissionCeiling } from "../../common/utils/assert-permission-ceiling.util.js";
import type { AuthModuleOptions } from "../../core/interfaces/auth-module-options.interface.js";
import { normalizeAuthPermissions } from "../../core/utils/normalize-auth-permissions.util.js";
import { resolveApiKeyPermissionCatalog } from "./resolve-api-key-permission-catalog.util.js";

/**
 * Applies scope defaults, validates catalog values, and enforces the configured key ceiling.
 * @param options - Authentication module configuration.
 * @param scope - Authorization scope to apply.
 * @param requested - Requested grants to validate.
 * @returns Validated API key permission restriction list.
 * @internal
 */
export function normalizeApiKeyPermissions(
  options: AuthModuleOptions,
  scope: "user" | "member" | "systemAccount",
  requested: readonly string[] | null | undefined,
): string[] {
  const { permissions, allowed, defaults } = resolveApiKeyPermissionCatalog(
    options,
    scope,
  );
  const normalized = normalizeAuthPermissions(
    requested === undefined ? defaults : (requested ?? []),
    permissions,
    scope === "user"
      ? "User API key"
      : scope === "member"
        ? "WorkspaceMember API key"
        : "System account API key",
  );
  assertPermissionCeiling(
    normalized,
    allowed,
    "API key permissions exceed configured allowedPermissions",
  );
  return normalized;
}
