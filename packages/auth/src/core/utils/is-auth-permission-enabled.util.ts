import { DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS } from "../../api-key/constants/system-account.constants.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Keeps stored enum values serializable while suppressing grants for disabled features.
 * @param options - Authentication configuration.
 * @param scope - Identity scope granting the permission.
 * @param permission - Configured permission value.
 * @param systemAccount - Whether the grants belong to a machine principal.
 * @returns Whether the feature implementing this permission is active.
 */
export function isAuthPermissionEnabled(
  options: AuthModuleOptions,
  scope: "user" | "workspace",
  permission: string,
  systemAccount = false,
): boolean {
  const features = resolveAuthFeatures(options.features);
  if (systemAccount) {
    return (
      features.systemApiKey &&
      DEFAULT_SYSTEM_ACCOUNT_PERMISSIONS.some(
        (allowed) => allowed === permission,
      ) &&
      (features.workspace || !permission.startsWith("admin.workspace:"))
    );
  }
  if (
    scope === "workspace" &&
    (!features.workspace || permission.startsWith("admin."))
  ) {
    return false;
  }
  if (permission.startsWith("user-api-key:")) {
    return features.userApiKey;
  }
  if (permission.startsWith("workspace-api-key:")) {
    return features.workspaceApiKey;
  }
  if (permission.startsWith("admin.system-account-api-key:")) {
    return features.systemApiKeyManagement;
  }
  if (permission.startsWith("admin.workspace:")) {
    return features.admin && features.workspace;
  }
  if (permission.startsWith("admin.")) {
    return features.admin;
  }
  if (permission.startsWith("workspace:")) {
    return (
      features.workspace &&
      (scope === "workspace" || permission === "workspace:create")
    );
  }
  return true;
}
