import { MikroORM } from "@mikro-orm/core";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { HashModule, HashService } from "@nest-boot/hash";
import { Mailer, MailerModule } from "@nest-boot/mailer";
import { MiddlewareManager, MiddlewareModule } from "@nest-boot/middleware";
import {
  RequestContextMiddleware,
  RequestContextModule,
} from "@nest-boot/request-context";
import { ValidatorModule } from "@nest-boot/validator";
import { Inject, Module, type NestMiddleware } from "@nestjs/common";
import {
  APP_GUARD,
  ApplicationConfig,
  DiscoveryModule,
  DiscoveryService,
} from "@nestjs/core";

import { adminProviders } from "./admin/admin.providers.js";
import { AdminUserService } from "./admin/services/admin-user.service.js";
import { SystemAccountService } from "./admin/services/system-account.service.js";
import { apiKeyProviders } from "./api-key/api-key.providers.js";
import { ApiKey } from "./api-key/entities/api-key.entity.js";
import { SystemAccount } from "./api-key/entities/system-account.entity.js";
import { ApiKeyRepository } from "./api-key/repositories/api-key.repository.js";
import { SystemAccountRepository } from "./api-key/repositories/system-account.repository.js";
import { ApiKeyService } from "./api-key/services/api-key.service.js";
import { SystemApiKeyService } from "./api-key/services/system-api-key.service.js";
import { UserApiKeyService } from "./api-key/services/user-api-key.service.js";
import { WorkspaceApiKeyService } from "./api-key/services/workspace-api-key.service.js";
import { createBaseApiKeySchema } from "./api-key/utils/create-base-api-key-schema.util.js";
import {
  BASE_MODULE_OPTIONS_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./auth.constants.js";
import { AuthEnumRegistry } from "./core/auth-enum-registry.js";
import { authServiceProviders } from "./core/auth-service.providers.js";
import { AUTH_TOKEN } from "./core/constants/auth.constants.js";
import { Account } from "./core/entities/account.entity.js";
import { Session } from "./core/entities/session.entity.js";
import { User } from "./core/entities/user.entity.js";
import { Verification } from "./core/entities/verification.entity.js";
import { AuthGuard } from "./core/guards/auth.guard.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { AuthMiddleware } from "./core/middlewares/auth.middleware.js";
import { AuthHandlerMiddleware } from "./core/middlewares/auth-handler.middleware.js";
import { AccountRepository } from "./core/repositories/account.repository.js";
import { SessionRepository } from "./core/repositories/session.repository.js";
import { UserRepository } from "./core/repositories/user.repository.js";
import { AuthResolver } from "./core/resolvers/auth.resolver.js";
import { SessionResolver } from "./core/resolvers/session.resolver.js";
import { UserResolver } from "./core/resolvers/user.resolver.js";
import { AccountService } from "./core/services/account.service.js";
import { AuthService } from "./core/services/auth.service.js";
import { AuthContextService } from "./core/services/auth-context.service.js";
import { SessionService } from "./core/services/session.service.js";
import { UserService } from "./core/services/user.service.js";
import { UserDeletionService } from "./core/services/user-deletion.service.js";
import { createAuthInstance } from "./core/utils/create-auth-instance.util.js";
import { defaultAuthRoute } from "./core/utils/default-auth-route.util.js";
import { resolveAuthFeatures } from "./core/utils/resolve-auth-features.util.js";
import { resolveAuthModuleOptions } from "./core/utils/resolve-auth-module-options.util.js";
import {
  OAUTH_JWT,
  OAUTH_RESOURCES,
} from "./oauth-provider/constants/oauth-provider.constants.js";
import { oauthProviderEntityMap } from "./oauth-provider/constants/oauth-provider-entity-map.constants.js";
import type { OAuthResourceOptions } from "./oauth-provider/interfaces/oauth-resource-options.interface.js";
import { OAuthConsentRepository } from "./oauth-provider/repositories/oauth-consent.repository.js";
import { OAuthAuthenticationService } from "./oauth-provider/services/oauth-authentication.service.js";
import { OAuthGrantService } from "./oauth-provider/services/oauth-grant.service.js";
import { Workspace } from "./workspace/entities/workspace.entity.js";
import { WorkspaceInvitation } from "./workspace/entities/workspace-invitation.entity.js";
import { WorkspaceMember } from "./workspace/entities/workspace-member.entity.js";
import { WorkspaceRepository } from "./workspace/repositories/workspace.repository.js";
import { WorkspaceInvitationRepository } from "./workspace/repositories/workspace-invitation.repository.js";
import { WorkspaceMemberRepository } from "./workspace/repositories/workspace-member.repository.js";
import { WorkspaceService } from "./workspace/services/workspace.service.js";
import { WorkspaceInvitationService } from "./workspace/services/workspace-invitation.service.js";
import { WorkspaceMemberService } from "./workspace/services/workspace-member.service.js";

/** Singleton core module hosting authentication entities, resolvers, services, and middlewares. */
@Module({
  imports: [
    ConfigModule,
    DiscoveryModule,
    RequestContextModule,
    MiddlewareModule,
    HashModule,
    MailerModule,
    GraphQLConnectionModule,
    ValidatorModule,
    DatabaseModule.forFeatureAsync({
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options: AuthModuleOptions = {}) => {
        const features = resolveAuthFeatures(options.features);
        return {
          entities: [
            User,
            Account,
            Session,
            Verification,
            ...(options.features?.oauthProvider
              ? Object.values(oauthProviderEntityMap)
              : []),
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
          ],
        };
      },
    }),
  ],
  providers: [
    OAuthAuthenticationService,
    OAuthGrantService,
    OAuthConsentRepository,
    WorkspaceMemberRepository,
    WorkspaceInvitationRepository,
    WorkspaceRepository,
    AccountRepository,
    UserRepository,
    SessionRepository,
    ApiKeyRepository,
    SystemAccountRepository,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
        DiscoveryService,
        ApplicationConfig,
      ],
      useFactory: (
        options: AuthModuleOptions | undefined,
        config: ConfigService,
        discovery: DiscoveryService,
        applicationConfig: ApplicationConfig,
      ) =>
        resolveAuthModuleOptions(
          options,
          config,
          options?.features?.oauthProvider
            ? discovery
                .getProviders()
                .filter(({ token }) => token === OAUTH_RESOURCES)
                .flatMap(
                  ({ instance }) =>
                    instance as readonly (string | OAuthResourceOptions)[],
                )
            : [],
          applicationConfig,
        ),
    },
    {
      provide: AuthEnumRegistry,
      inject: [MODULE_OPTIONS_TOKEN, AUTH_TOKEN],
      useFactory: (options: AuthModuleOptions) => new AuthEnumRegistry(options),
    },
    AuthResolver,
    UserResolver,
    SessionResolver,
    ...authServiceProviders,
    ...adminProviders,
    ...apiKeyProviders,
    AuthContextService,
    ApiKeyService,
    AccountService,
    AuthService,
    UserDeletionService,
    AuthGuard,
    AuthHandlerMiddleware,
    AuthMiddleware,
    {
      provide: APP_GUARD,
      useExisting: AuthGuard,
    },
    {
      provide: AUTH_TOKEN,
      inject: [
        MODULE_OPTIONS_TOKEN,
        MikroORM,
        Mailer,
        HashService,
        UserDeletionService,
        AuthContextService,
        ApplicationConfig,
        OAuthGrantService,
        { token: OAUTH_JWT, optional: true },
      ],
      useFactory: createAuthInstance,
    },
  ],
  exports: [
    WorkspaceMemberRepository,
    WorkspaceInvitationRepository,
    WorkspaceRepository,
    AccountRepository,
    UserRepository,
    SessionRepository,
    ApiKeyRepository,
    SystemAccountRepository,
    MODULE_OPTIONS_TOKEN,
    AdminUserService,
    ApiKeyService,
    AccountService,
    SystemAccountService,
    SystemApiKeyService,
    UserService,
    UserApiKeyService,
    WorkspaceApiKeyService,
    AuthGuard,
    AuthService,
    SessionService,
    WorkspaceService,
    WorkspaceMemberService,
    WorkspaceInvitationService,
  ],
})
export class AuthCoreModule {
  /**
   * Creates a new AuthCoreModule instance and mounts auth middlewares.
   * @param options - Resolved auth module configuration options
   * @param middlewareManager - Middleware manager for registering auth middleware
   * @param authHandlerMiddleware - The dependency-injected auth endpoint handler
   * @param authMiddleware - The auth middleware instance
   * @param applicationConfig - Routing configuration finalized before middleware registration.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly middlewareManager: MiddlewareManager,
    @Inject(AuthHandlerMiddleware)
    private readonly authHandlerMiddleware: NestMiddleware,
    private readonly authMiddleware: AuthMiddleware,
    applicationConfig: ApplicationConfig,
  ) {
    // NestFactory.create() runs this constructor before setGlobalPrefix().
    const routes = [
      this.options.basePath ?? {
        resolvePath: () => defaultAuthRoute(applicationConfig),
      },
    ];
    if (options.features?.oauthProvider) {
      routes.push(
        "/.well-known/oauth-authorization-server/{*issuer}",
        "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/{*resource}",
      );
    }
    this.middlewareManager.globalExclude(...routes);

    this.middlewareManager
      .apply(this.authHandlerMiddleware)
      .disableGlobalExcludeRoutes()
      .forRoutes(...routes);

    const proxy = this.middlewareManager
      .apply(this.authMiddleware)
      .dependencies(RequestContextMiddleware);

    if (this.options.middleware?.excludeRoutes) {
      proxy.exclude(...this.options.middleware.excludeRoutes);
    }

    proxy.forRoutes(
      ...(this.options.middleware?.includeRoutes ?? ["/{*path}"]),
    );
  }
}
