import { resolveApiKeyPermissionCatalog } from "../../api-key/utils/resolve-api-key-permission-catalog.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { OAUTH_OFFLINE_ACCESS } from "../../oauth-provider/constants/oauth-provider.constants.js";
import type { ResolvedOAuthProviderOptions } from "../../oauth-provider/types/resolved-oauth-provider-options.type.js";
import { hasOAuthProvider } from "../../oauth-provider/utils/has-oauth-provider.util.js";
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

  if (options.features?.oauthProvider) {
    if (
      !features.workspace ||
      !options.oauthProvider?.allowedPermissions.length
    ) {
      throw new Error(
        "OAuth provider requires features.workspace and oauthProvider.allowedPermissions",
      );
    }
    if (!hasOAuthProvider(options)) {
      throw new Error(
        "Set AUTH_URL or APP_URL to resolve the OAuth resource and consent page, or configure both URLs explicitly",
      );
    }
    const provider: ResolvedOAuthProviderOptions = options.oauthProvider;
    if (!["http:", "https:"].includes(new URL(provider.consentPage).protocol)) {
      throw new Error("OAuth provider requires an HTTP(S) consent page");
    }
    const paths = new Set<string>();
    for (const {
      identifier,
      allowedScopes,
      accessTokenTtl,
      refreshTokenTtl,
    } of provider.resources) {
      const resource = new URL(identifier);
      const loopback =
        resource.hostname === "localhost" ||
        resource.hostname === "[::1]" ||
        /^127(?:\.\d+){3}$/.test(resource.hostname);
      if (
        identifier.includes("?") ||
        identifier.includes("#") ||
        resource.username ||
        resource.password ||
        identifier.endsWith("/") ||
        (resource.protocol !== "https:" &&
          !(loopback && resource.protocol === "http:"))
      ) {
        throw new Error(
          "OAuth provider requires an HTTPS resource URL (HTTP on loopback only) without credentials, query, fragment or trailing slash",
        );
      }
      const path = resource.pathname.toLowerCase();
      if (paths.has(path)) {
        throw new Error("Duplicate OAuth resource path: " + path);
      }
      paths.add(path);
      for (const ttl of [accessTokenTtl, refreshTokenTtl]) {
        if (ttl !== undefined && (!Number.isSafeInteger(ttl) || ttl < 1)) {
          throw new Error(
            "OAuth resource TTL must be a positive integer in seconds",
          );
        }
      }
      if (allowedScopes) {
        assertAuthPermissionSubset(
          allowedScopes,
          [...provider.allowedPermissions, OAUTH_OFFLINE_ACCESS],
          "resource.allowedScopes",
          "OAuth scopes",
        );
      }
    }
    assertAuthPermissionList(
      options.oauthProvider.allowedPermissions,
      workspacePermissions,
      "oauthProvider.allowedPermissions",
    );
    assertAuthPermissionSubset(
      options.oauthProvider.defaultPermissions ?? [],
      options.oauthProvider.allowedPermissions,
      "oauthProvider.defaultPermissions",
      "oauthProvider.allowedPermissions",
    );
  }
  assertAuthRolePermissions(userRoles, userPermissions, "user");
  if (options.features?.workspace === true) {
    assertAuthRolePermissions(
      workspaceRoles,
      workspacePermissions,
      "workspace",
    );
  }
  if (
    options.features?.apiKey?.enabled === true &&
    options.features?.apiKey?.workspace === true &&
    !features.workspace
  ) {
    throw new Error(
      "features.apiKey.workspace requires features.workspace: true",
    );
  }
  if (
    options.apiKey &&
    ("defaultPermissions" in options.apiKey ||
      "allowedPermissions" in options.apiKey)
  ) {
    throw new Error(
      "Configure API key permissions under apiKey.user or apiKey.workspace",
    );
  }
  if (options.apiKey && "member" in options.apiKey) {
    throw new Error("apiKey.member has been removed; use apiKey.workspace");
  }
  if (options.apiKey && "systemAccount" in options.apiKey) {
    throw new Error("apiKey.systemAccount has been removed; use apiKey.system");
  }
  for (const scope of ["user", "member", "systemAccount"] as const) {
    const scopeName =
      scope === "member"
        ? "workspace"
        : scope === "systemAccount"
          ? "system"
          : scope;
    const active =
      scope === "user"
        ? features.userApiKey
        : scope === "member"
          ? features.workspaceApiKey
          : features.systemApiKey;
    if (!active) {
      continue;
    }
    const { permissions: catalog, defaults } = resolveApiKeyPermissionCatalog(
      options,
      scope,
    );
    const configured = options.apiKey?.[scopeName];
    const allowed = configured?.allowedPermissions ?? catalog;
    assertAuthPermissionList(
      allowed,
      catalog,
      `apiKey.${scopeName}.allowedPermissions`,
    );
    assertAuthPermissionList(
      defaults,
      catalog,
      `apiKey.${scopeName}.defaultPermissions`,
    );
    assertAuthPermissionSubset(
      defaults,
      allowed,
      `apiKey.${scopeName}.defaultPermissions`,
      `apiKey.${scopeName}.allowedPermissions`,
    );
  }
  assertAuthRolesExist(
    userRoles,
    [options.user?.defaultRole ?? DEFAULT_USER_ROLE],
    "user.defaultRole",
  );
  assertAuthRolesExist(
    userRoles,
    options.user?.adminRoles ?? DEFAULT_USER_ADMIN_ROLES,
    "user.adminRoles",
  );
  if (options.features?.workspace !== true) {
    return;
  }
  assertAuthRolesExist(
    workspaceRoles,
    [options.workspace?.defaultRole ?? DEFAULT_WORKSPACE_ROLE],
    "workspace.defaultRole",
  );
  assertAuthRolesExist(
    workspaceRoles,
    [options.workspace?.creatorRole ?? DEFAULT_WORKSPACE_CREATOR_ROLE],
    "workspace.creatorRole",
  );
}
