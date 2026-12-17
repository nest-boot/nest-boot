import type { DynamicEnumRegistry } from "@nest-boot/graphql";

import { SystemAccountPermission } from "../../admin/enums/system-account-permission.enum.js";
import { SystemApiKeyPermission } from "../../api-key/enums/system-api-key-permission.enum.js";
import { UserApiKeyPermission } from "../../api-key/enums/user-api-key-permission.enum.js";
import { WorkspaceApiKeyPermission } from "../../api-key/enums/workspace-api-key-permission.enum.js";
import { resolveApiKeyPermissionCatalog } from "../../api-key/utils/resolve-api-key-permission-catalog.util.js";
import { createPermissionEnum } from "../../common/utils/create-permission-enum.util.js";
import { createRoleEnum } from "../../common/utils/create-role-enum.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { OAuthScope } from "../../oauth-provider/enums/oauth-scope.enum.js";
import { resolveOAuthScopes } from "../../oauth-provider/utils/resolve-oauth-scopes.util.js";
import { WorkspacePermission } from "../../workspace/enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../../workspace/enums/workspace-role.enum.js";
import { UserPermission } from "../enums/user-permission.enum.js";
import { UserRole } from "../enums/user-role.enum.js";
import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/**
 * Registers the application catalogs used to parse inputs and serialize stored grants.
 * @param registry - Enum definitions for this application.
 * @param options - Resolved Auth configuration.
 */
export function registerAuthEnums(
  registry: DynamicEnumRegistry,
  options: AuthModuleOptions,
) {
  const user = resolveAuthCatalog(options, "user");
  const workspace = resolveAuthCatalog(options, "workspace");
  registry.register(UserRole, createRoleEnum(user.roles, "user"));
  registry.register(
    WorkspaceRole,
    createRoleEnum(workspace.roles, "workspace"),
  );
  registry.register(UserPermission, createPermissionEnum(user.permissions));
  registry.register(
    WorkspacePermission,
    createPermissionEnum(workspace.permissions),
  );
  registry.register(
    OAuthScope,
    createPermissionEnum(resolveOAuthScopes(options)),
  );

  // Existing keys can still carry permissions removed from the creation allowlist.
  const keyValues = (scope: "user" | "member" | "systemAccount") =>
    createPermissionEnum(
      resolveApiKeyPermissionCatalog(options, scope).permissions,
    );
  registry.register(UserApiKeyPermission, keyValues("user"));
  registry.register(WorkspaceApiKeyPermission, keyValues("member"));
  const system = keyValues("systemAccount");
  registry.register(SystemAccountPermission, system);
  registry.register(SystemApiKeyPermission, system);
}
