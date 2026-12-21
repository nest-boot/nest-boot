import type { DynamicEnumType, GraphQLEnumOptions } from "@nest-boot/graphql";
import type { GraphQLEnumValueConfigMap } from "graphql";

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
import { WorkspaceInvitationStatus } from "../../workspace/enums/workspace-invitation-status.enum.js";
import { WorkspaceMemberStatus } from "../../workspace/enums/workspace-member-status.enum.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { WorkspacePermission } from "../../workspace/enums/workspace-permission.enum.js";
import { WorkspaceRole } from "../../workspace/enums/workspace-role.enum.js";
import { UserPermission } from "../enums/user-permission.enum.js";
import { UserRole } from "../enums/user-role.enum.js";
import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

type AuthEnum =
  | GraphQLEnumOptions
  | typeof WorkspaceMemberStatus
  | typeof WorkspaceInvitationStatus
  | typeof WorkspaceMemberType;

/**
 * Builds the enum definitions used by this application's Auth resolvers.
 * @param config - Static feature declarations for this application.
 * @returns Enum definitions for the enabled GraphQL features.
 */
export function createAuthEnums(config: AuthFeatureOptions): AuthEnum[] {
  const options = { features: config };
  const features = resolveAuthFeatures(config);
  const enums: AuthEnum[] = [];
  const add = (type: DynamicEnumType, values: GraphQLEnumValueConfigMap) =>
    enums.push({ type, values });
  const user = resolveAuthCatalog(options, "user");
  add(UserRole, createRoleEnum(user.roles, "user"));
  add(UserPermission, createPermissionEnum(user.permissions));
  if (features.workspace) {
    const workspace = resolveAuthCatalog(options, "workspace");
    enums.push(
      WorkspaceMemberStatus,
      WorkspaceInvitationStatus,
      WorkspaceMemberType,
    );
    add(WorkspaceRole, createRoleEnum(workspace.roles, "workspace"));
    add(WorkspacePermission, createPermissionEnum(workspace.permissions));
  }
  if (config.oauthProvider?.enabled) {
    add(OAuthScope, createPermissionEnum(resolveOAuthScopes(options)));
  }

  // Existing keys can still carry permissions removed from the creation allowlist.
  const keyValues = (scope: "user" | "member" | "systemAccount") =>
    createPermissionEnum(
      resolveApiKeyPermissionCatalog(options, scope).permissions,
    );
  if (features.userApiKey) {
    add(UserApiKeyPermission, keyValues("user"));
  }
  if (features.workspaceApiKey) {
    add(WorkspaceApiKeyPermission, keyValues("member"));
  }
  if (features.admin) {
    const system = keyValues("systemAccount");
    add(SystemAccountPermission, system);
    if (features.systemApiKeyManagement) {
      add(SystemApiKeyPermission, system);
    }
  }
  return enums;
}
