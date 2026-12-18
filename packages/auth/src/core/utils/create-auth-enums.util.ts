import type { GraphQLEnumOptions } from "@nest-boot/graphql";
import type { GraphQLEnumValueConfigMap } from "graphql";

import { systemAccountPermissionEnum } from "../../admin/enums/system-account-permission.enum.js";
import { systemApiKeyPermissionEnum } from "../../api-key/enums/system-api-key-permission.enum.js";
import { userApiKeyPermissionEnum } from "../../api-key/enums/user-api-key-permission.enum.js";
import { workspaceApiKeyPermissionEnum } from "../../api-key/enums/workspace-api-key-permission.enum.js";
import { resolveApiKeyPermissionCatalog } from "../../api-key/utils/resolve-api-key-permission-catalog.util.js";
import { createPermissionEnum } from "../../common/utils/create-permission-enum.util.js";
import { createRoleEnum } from "../../common/utils/create-role-enum.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { oauthScopeEnum } from "../../oauth-provider/enums/oauth-scope.enum.js";
import { resolveOAuthScopes } from "../../oauth-provider/utils/resolve-oauth-scopes.util.js";
import { workspaceInvitationStatusEnum } from "../../workspace/enums/workspace-invitation-status.enum.js";
import { workspaceMemberStatusEnum } from "../../workspace/enums/workspace-member-status.enum.js";
import { workspaceMemberTypeEnum } from "../../workspace/enums/workspace-member-type.enum.js";
import { workspacePermissionEnum } from "../../workspace/enums/workspace-permission.enum.js";
import { workspaceRoleEnum } from "../../workspace/enums/workspace-role.enum.js";
import { userPermissionEnum } from "../enums/user-permission.enum.js";
import { userRoleEnum } from "../enums/user-role.enum.js";
import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Builds the enum definitions used by this application's Auth resolvers.
 * @param config - Static feature declarations for this application.
 * @returns Enum definitions for the enabled GraphQL features.
 */
export function createAuthEnums(
  config: AuthFeatureOptions,
): GraphQLEnumOptions[] {
  const options = { features: config };
  const features = resolveAuthFeatures(config);
  const enums: GraphQLEnumOptions[] = [];
  const add = (
    definition: Pick<GraphQLEnumOptions, "type" | "name" | "description">,
    values: GraphQLEnumValueConfigMap,
  ) => enums.push({ ...definition, values });
  const user = resolveAuthCatalog(options, "user");
  add(userRoleEnum, createRoleEnum(user.roles, "user"));
  add(userPermissionEnum, createPermissionEnum(user.permissions));
  if (features.workspace) {
    const workspace = resolveAuthCatalog(options, "workspace");
    enums.push(
      workspaceMemberStatusEnum,
      workspaceInvitationStatusEnum,
      workspaceMemberTypeEnum,
    );
    add(workspaceRoleEnum, createRoleEnum(workspace.roles, "workspace"));
    add(workspacePermissionEnum, createPermissionEnum(workspace.permissions));
  }
  if (config.oauthProvider?.enabled) {
    add(oauthScopeEnum, createPermissionEnum(resolveOAuthScopes(options)));
  }

  // Existing keys can still carry permissions removed from the creation allowlist.
  const keyValues = (scope: "user" | "member" | "systemAccount") =>
    createPermissionEnum(
      resolveApiKeyPermissionCatalog(options, scope).permissions,
    );
  if (features.userApiKey) {
    add(userApiKeyPermissionEnum, keyValues("user"));
  }
  if (features.workspaceApiKey) {
    add(workspaceApiKeyPermissionEnum, keyValues("member"));
  }
  if (features.admin) {
    const system = keyValues("systemAccount");
    add(systemAccountPermissionEnum, system);
    if (features.systemApiKeyManagement) {
      add(systemApiKeyPermissionEnum, system);
    }
  }
  return enums;
}
