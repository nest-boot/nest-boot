import { AdminSessionResolver } from "../../admin/resolvers/admin-session.resolver.js";
import { AdminUserResolver } from "../../admin/resolvers/admin-user.resolver.js";
import { SystemAccountResolver } from "../../admin/resolvers/system-account.resolver.js";
import { SystemApiKeyResolver } from "../../api-key/resolvers/system-api-key.resolver.js";
import { SystemApiKeyRelationResolver } from "../../api-key/resolvers/system-api-key-relation.resolver.js";
import { UserApiKeyResolver } from "../../api-key/resolvers/user-api-key.resolver.js";
import { UserApiKeyRelationResolver } from "../../api-key/resolvers/user-api-key-relation.resolver.js";
import { WorkspaceApiKeyResolver } from "../../api-key/resolvers/workspace-api-key.resolver.js";
import { WorkspaceApiKeyConnectionResolver } from "../../api-key/resolvers/workspace-api-key-connection.resolver.js";
import { WorkspaceApiKeyRelationResolver } from "../../api-key/resolvers/workspace-api-key-relation.resolver.js";
import { OAuthScopeResolver } from "../../oauth-provider/resolvers/oauth-scope.resolver.js";
import { UserWorkspaceResolver } from "../../workspace/resolvers/user-workspace.resolver.js";
import { WorkspaceResolver } from "../../workspace/resolvers/workspace.resolver.js";
import { WorkspaceInvitationResolver } from "../../workspace/resolvers/workspace-invitation.resolver.js";
import { WorkspaceMemberResolver } from "../../workspace/resolvers/workspace-member.resolver.js";
import type { AuthFeatureOptions } from "../interfaces/auth-feature-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Selects the resolver classes Nest will discover during bootstrap.
 * @param options - Synchronous feature switches.
 * @returns Resolver providers for enabled features.
 */
export function authResolvers(options?: AuthFeatureOptions) {
  const features = resolveAuthFeatures(options);
  return [
    ...(options?.oauthProvider?.enabled ? [OAuthScopeResolver] : []),
    ...(features.admin
      ? [SystemAccountResolver, AdminUserResolver, AdminSessionResolver]
      : []),
    ...(features.userApiKey
      ? [UserApiKeyResolver, UserApiKeyRelationResolver]
      : []),
    ...(features.workspaceApiKey
      ? [
          WorkspaceApiKeyResolver,
          WorkspaceApiKeyConnectionResolver,
          WorkspaceApiKeyRelationResolver,
        ]
      : []),
    ...(features.systemApiKeyManagement
      ? [SystemApiKeyResolver, SystemApiKeyRelationResolver]
      : []),
    ...(features.workspace
      ? [
          WorkspaceResolver,
          WorkspaceMemberResolver,
          WorkspaceInvitationResolver,
          UserWorkspaceResolver,
        ]
      : []),
  ];
}
