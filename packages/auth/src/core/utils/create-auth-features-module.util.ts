import { DatabaseModule } from "@nest-boot/database";
import { HashModule } from "@nest-boot/hash";
import type { DynamicModule, Provider, Type } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { AdminSessionResolver } from "../../admin/resolvers/admin-session.resolver.js";
import { AdminUserResolver } from "../../admin/resolvers/admin-user.resolver.js";
import { SystemAccountResolver } from "../../admin/resolvers/system-account.resolver.js";
import { AdminUserService } from "../../admin/services/admin-user.service.js";
import { AdminUserCredentialService } from "../../admin/services/admin-user-credential.service.js";
import { AdminUserModerationService } from "../../admin/services/admin-user-moderation.service.js";
import { SystemAccountService } from "../../admin/services/system-account.service.js";
import { ApiKey } from "../../api-key/entities/api-key.entity.js";
import { SystemAccount } from "../../api-key/entities/system-account.entity.js";
import { ApiKeyUsageInterceptor } from "../../api-key/interceptors/api-key-usage.interceptor.js";
import { SystemApiKeyResolver } from "../../api-key/resolvers/system-api-key.resolver.js";
import { SystemApiKeyRelationResolver } from "../../api-key/resolvers/system-api-key-relation.resolver.js";
import { UserApiKeyResolver } from "../../api-key/resolvers/user-api-key.resolver.js";
import { UserApiKeyRelationResolver } from "../../api-key/resolvers/user-api-key-relation.resolver.js";
import { WorkspaceApiKeyResolver } from "../../api-key/resolvers/workspace-api-key.resolver.js";
import { WorkspaceApiKeyConnectionResolver } from "../../api-key/resolvers/workspace-api-key-connection.resolver.js";
import { WorkspaceApiKeyRelationResolver } from "../../api-key/resolvers/workspace-api-key-relation.resolver.js";
import { ApiKeyAuthenticationService } from "../../api-key/services/api-key-authentication.service.js";
import { SystemApiKeyService } from "../../api-key/services/system-api-key.service.js";
import { UserApiKeyService } from "../../api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "../../api-key/services/workspace-api-key.service.js";
import { createBaseApiKeySchema } from "../../api-key/utils/create-base-api-key-schema.util.js";
import { AUTH_FEATURES_TOKEN } from "../../auth.constants.js";
import { Workspace } from "../../workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "../../workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "../../workspace/entities/workspace-member.entity.js";
import { UserWorkspaceResolver } from "../../workspace/resolvers/user-workspace.resolver.js";
import { WorkspaceResolver } from "../../workspace/resolvers/workspace.resolver.js";
import { WorkspaceInvitationResolver } from "../../workspace/resolvers/workspace-invitation.resolver.js";
import { WorkspaceMemberResolver } from "../../workspace/resolvers/workspace-member.resolver.js";
import { WorkspaceService } from "../../workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "../../workspace/services/workspace-invitation.service.js";
import { WorkspaceInvitationLifecycleService } from "../../workspace/services/workspace-invitation-lifecycle.service.js";
import { WorkspaceMemberService } from "../../workspace/services/workspace-member.service.js";
import { WorkspaceMemberMutationService } from "../../workspace/services/workspace-member-mutation.service.js";
import type { AuthFeaturesOptions } from "../interfaces/auth-features-options.interface.js";
import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

/**
 * Builds the global dynamic module registering only the enabled optional auth
 * entities, services, and GraphQL resolvers as standard NestJS class providers.
 * @param rawFeatures - Synchronous feature flags from `AuthModule.forRoot` / `forRootAsync`.
 * @param coreModule - Reference to `AuthCoreModule` for internal service visibility.
 * @returns Global dynamic module hosting enabled feature providers and entities.
 */
export function createAuthFeaturesModule(
  rawFeatures: AuthFeaturesOptions | undefined,
  coreModule: Type,
): DynamicModule {
  const features = resolveAuthFeatures({ features: rawFeatures });

  const featureEntities = [
    ...(features.apiKey
      ? [
          createBaseApiKeySchema({
            user: features.userApiKey,
            workspace: features.workspaceApiKey,
            system: features.systemApiKey,
          }),
          ApiKey,
        ]
      : []),
    ...(features.systemAccount ? [SystemAccount] : []),
    ...(features.workspace
      ? [Workspace, WorkspaceMember, WorkspaceInvitation]
      : []),
  ];

  const providers: Provider[] = [
    { provide: AUTH_FEATURES_TOKEN, useValue: rawFeatures ?? {} },
  ];
  const exportedTokens: (symbol | Type)[] = [AUTH_FEATURES_TOKEN];

  if (features.workspace) {
    providers.push(
      WorkspaceService,
      WorkspaceMemberMutationService,
      WorkspaceMemberService,
      WorkspaceInvitationLifecycleService,
      WorkspaceInvitationService,
      WorkspaceResolver,
      WorkspaceMemberResolver,
      WorkspaceInvitationResolver,
      UserWorkspaceResolver,
    );
    exportedTokens.push(
      WorkspaceService,
      WorkspaceMemberService,
      WorkspaceInvitationService,
    );
  }

  if (features.admin) {
    providers.push(
      SystemAccountService,
      AdminUserCredentialService,
      AdminUserModerationService,
      AdminUserService,
      SystemAccountResolver,
      AdminUserResolver,
      AdminSessionResolver,
    );
    exportedTokens.push(AdminUserService, SystemAccountService);
  }

  if (features.apiKey) {
    providers.push(ApiKeyAuthenticationService, ApiKeyUsageInterceptor, {
      provide: APP_INTERCEPTOR,
      useExisting: ApiKeyUsageInterceptor,
    });
    exportedTokens.push(ApiKeyAuthenticationService);
  }

  if (features.userApiKey) {
    providers.push(
      UserApiKeyService,
      UserApiKeyResolver,
      UserApiKeyRelationResolver,
    );
    exportedTokens.push(UserApiKeyService);
  }

  if (features.workspaceApiKey) {
    providers.push(
      WorkspaceApiKeyService,
      WorkspaceApiKeyResolver,
      WorkspaceApiKeyConnectionResolver,
      WorkspaceApiKeyRelationResolver,
    );
    exportedTokens.push(WorkspaceApiKeyService);
  }

  if (features.systemApiKeyManagement) {
    providers.push(
      SystemApiKeyService,
      SystemApiKeyResolver,
      SystemApiKeyRelationResolver,
    );
    exportedTokens.push(SystemApiKeyService);
  }

  return {
    global: true,
    module: class AuthFeaturesHostModule {},
    imports: [
      HashModule,
      coreModule,
      ...(featureEntities.length > 0
        ? [DatabaseModule.forFeature({ entities: featureEntities })]
        : []),
    ],
    providers,
    exports: exportedTokens,
  };
}
