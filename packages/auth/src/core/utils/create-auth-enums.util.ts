import type { DynamicEnumType, GraphQLEnumOptions } from "@nest-boot/graphql";
import type { GraphQLEnumValueConfigMap } from "graphql";

import { Permission } from "../../common/enums/permission.enum.js";
import { createPermissionEnum } from "../../common/utils/create-permission-enum.util.js";
import { createRoleEnum } from "../../common/utils/create-role-enum.util.js";
import { resolveAuthCatalog } from "../../common/utils/resolve-auth-catalog.util.js";
import { OAuthScope } from "../../oauth-provider/enums/oauth-scope.enum.js";
import { resolveOAuthScopes } from "../../oauth-provider/utils/resolve-oauth-scopes.util.js";
import { WorkspaceInvitationStatus } from "../../workspace/enums/workspace-invitation-status.enum.js";
import { WorkspaceMemberStatus } from "../../workspace/enums/workspace-member-status.enum.js";
import { WorkspaceMemberType } from "../../workspace/enums/workspace-member-type.enum.js";
import { WorkspaceRole } from "../../workspace/enums/workspace-role.enum.js";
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
  const workspace = resolveAuthCatalog(options, "workspace");
  add(
    Permission,
    createPermissionEnum([...user.permissions, ...workspace.permissions]),
  );
  if (features.workspace) {
    enums.push(
      WorkspaceMemberStatus,
      WorkspaceInvitationStatus,
      WorkspaceMemberType,
    );
    add(WorkspaceRole, createRoleEnum(workspace.roles, "workspace"));
  }
  if (config.oauthProvider?.enabled) {
    add(OAuthScope, createPermissionEnum(resolveOAuthScopes(options)));
  }

  return enums;
}
