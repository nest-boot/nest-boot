import { resolveApiKeyPermissionCatalog } from "../../api-key/utils/resolve-api-key-permission-catalog.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { hasOAuthProvider } from "../../oauth-provider/utils/has-oauth-provider.util.js";
import { validateOAuthResources } from "../../oauth-provider/utils/validate-oauth-resources.util.js";
import {
  DEFAULT_WORKSPACE_CREATOR_ROLE,
  DEFAULT_WORKSPACE_ROLE,
} from "../../workspace/constants/workspace.constants.js";
import {
  DEFAULT_USER_ADMIN_ROLES,
  DEFAULT_USER_ROLE,
} from "../constants/user.constants.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";
import { assertAuthPermissionList } from "./assert-auth-permission-list.util.js";
import { assertAuthPermissionSubset } from "./assert-auth-permission-subset.util.js";
import { assertAuthRolePermissions } from "./assert-auth-role-permissions.util.js";
import { assertAuthRolesExist } from "./assert-auth-roles-exist.util.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Validates authentication options before constructing Better Auth.
 * @param options - Authentication module configuration.
 */
export function validateAuthOptions(options: AuthModuleOptions): void {
  const features = resolveAuthFeatures(options.features);
  const { roles: userRoles, permissions: userPermissions } = resolveAuthCatalog(
    options,
    "user",
  );
  const { roles: workspaceRoles, permissions: workspacePermissions } =
    resolveAuthCatalog(options, "workspace");

  const oauthProvider = options.features?.oauthProvider;
  if (oauthProvider?.enabled) {
    if (!features.workspace || !oauthProvider.allowedPermissions?.length) {
      throw new Error(
        "OAuth provider requires features.workspace.enabled and features.oauthProvider.allowedPermissions",
      );
    }
    if (!hasOAuthProvider(options)) {
      throw new Error(
        "Set APP_URL, AUTH_URL or oauthProvider.consentPage to resolve the OAuth consent page",
      );
    }
    const provider = options.oauthProvider;
    if (!["http:", "https:"].includes(new URL(provider.consentPage).protocol)) {
      throw new Error("OAuth provider requires an HTTP(S) consent page");
    }
    validateOAuthResources(provider);
    assertAuthPermissionList(
      oauthProvider.allowedPermissions,
      workspacePermissions,
      "features.oauthProvider.allowedPermissions",
    );
    assertAuthPermissionSubset(
      oauthProvider.defaultPermissions ?? [],
      oauthProvider.allowedPermissions,
      "features.oauthProvider.defaultPermissions",
      "features.oauthProvider.allowedPermissions",
    );
  }
  assertAuthRolePermissions(userRoles, userPermissions, "user");
  if (features.workspace) {
    assertAuthRolePermissions(
      workspaceRoles,
      workspacePermissions,
      "workspace",
    );
  }
  if (options.features?.apiKey?.workspace?.enabled && !features.workspace) {
    throw new Error(
      "features.apiKey.workspace requires features.workspace.enabled",
    );
  }
  for (const [scopeName, scope] of [
    ["user", "user"],
    ["workspace", "member"],
    ["system", "systemAccount"],
  ] as const) {
    const configured = options.features?.apiKey?.[scopeName];
    if (!configured?.enabled) {
      continue;
    }
    const { permissions: catalog, defaults } = resolveApiKeyPermissionCatalog(
      options,
      scope,
    );
    const allowed = configured.allowedPermissions ?? catalog;
    assertAuthPermissionList(
      allowed,
      catalog,
      `features.apiKey.${scopeName}.allowedPermissions`,
    );
    assertAuthPermissionList(
      defaults,
      catalog,
      `features.apiKey.${scopeName}.defaultPermissions`,
    );
    assertAuthPermissionSubset(
      defaults,
      allowed,
      `features.apiKey.${scopeName}.defaultPermissions`,
      `features.apiKey.${scopeName}.allowedPermissions`,
    );
  }
  assertAuthRolesExist(
    userRoles,
    [options.features?.user?.defaultRole ?? DEFAULT_USER_ROLE],
    "features.user.defaultRole",
  );
  assertAuthRolesExist(
    userRoles,
    options.features?.user?.adminRoles ?? DEFAULT_USER_ADMIN_ROLES,
    "features.user.adminRoles",
  );
  if (!features.workspace) {
    return;
  }
  assertAuthRolesExist(
    workspaceRoles,
    [options.features?.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE],
    "features.workspace.defaultRole",
  );
  assertAuthRolesExist(
    workspaceRoles,
    [
      options.features?.workspace?.creatorRole ??
        DEFAULT_WORKSPACE_CREATOR_ROLE,
    ],
    "features.workspace.creatorRole",
  );
}
