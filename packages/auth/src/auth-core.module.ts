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
import { APP_GUARD, ApplicationConfig } from "@nestjs/core";

import { ApiKeyService } from "./api-key/services/api-key.service.js";
import {
  AUTH_FEATURES_TOKEN,
  BASE_MODULE_OPTIONS_TOKEN,
  MODULE_OPTIONS_TOKEN,
} from "./auth.constants.js";
import { AuthEnumRegistry } from "./core/auth-enum-registry.js";
import { AUTH_TOKEN } from "./core/constants/auth.constants.js";
import { Account } from "./core/entities/account.entity.js";
import { Session } from "./core/entities/session.entity.js";
import { User } from "./core/entities/user.entity.js";
import { Verification } from "./core/entities/verification.entity.js";
import { AuthGuard } from "./core/guards/auth.guard.js";
import type { AuthModuleOptions } from "./core/interfaces/auth-module-options.interface.js";
import { AuthMiddleware } from "./core/middlewares/auth.middleware.js";
import { AuthHandlerMiddleware } from "./core/middlewares/auth-handler.middleware.js";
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
import { resolveAuthModuleOptions } from "./core/utils/resolve-auth-module-options.util.js";

/** Singleton core module hosting core authentication entities, resolvers, services, and middlewares. */
@Module({
  imports: [
    ConfigModule,
    RequestContextModule,
    MiddlewareModule,
    HashModule,
    MailerModule,
    GraphQLConnectionModule,
    ValidatorModule,
    DatabaseModule.forFeature({
      entities: [User, Account, Session, Verification],
    }),
  ],
  providers: [
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [
        { token: BASE_MODULE_OPTIONS_TOKEN, optional: true },
        ConfigService,
        { token: AUTH_FEATURES_TOKEN, optional: true },
      ],
      useFactory: resolveAuthModuleOptions,
    },
    {
      provide: AuthEnumRegistry,
      inject: [MODULE_OPTIONS_TOKEN, AUTH_TOKEN],
      useFactory: (options: AuthModuleOptions) => new AuthEnumRegistry(options),
    },
    AuthResolver,
    UserResolver,
    SessionResolver,
    UserService,
    SessionService,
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
      ],
      useFactory: createAuthInstance,
    },
  ],
  exports: [
    MODULE_OPTIONS_TOKEN,
    ApiKeyService,
    AccountService,
    AuthContextService,
    UserDeletionService,
    UserService,
    AuthGuard,
    AuthService,
    SessionService,
  ],
})
export class AuthCoreModule {
  /**
   * Creates a new AuthCoreModule instance and mounts auth middlewares.
   * @param options - Resolved auth module configuration options.
   * @param middlewareManager - Middleware manager for registering auth middleware.
   * @param authHandlerMiddleware - The dependency-injected auth endpoint handler.
   * @param authMiddleware - The auth middleware instance.
   */
  constructor(
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: AuthModuleOptions = {},
    private readonly middlewareManager: MiddlewareManager,
    @Inject(AuthHandlerMiddleware)
    private readonly authHandlerMiddleware: NestMiddleware,
    private readonly authMiddleware: AuthMiddleware,
  ) {
    const basePath = this.options.basePath ?? "/auth";

    this.middlewareManager.globalExclude(basePath);

    this.middlewareManager
      .apply(this.authHandlerMiddleware)
      .disableGlobalExcludeRoutes()
      .forRoutes(basePath);

    const proxy = this.middlewareManager
      .apply(this.authMiddleware)
      .dependencies(RequestContextMiddleware);

    if (this.options.middleware?.excludeRoutes) {
      proxy.exclude(...this.options.middleware.excludeRoutes);
    }

    proxy.forRoutes(...(this.options.middleware?.includeRoutes ?? ["*"]));
  }
}
