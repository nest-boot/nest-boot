import { EntityManager, MikroORM, type Options } from "@mikro-orm/core";
import {
  CONTEXT_NAMES,
  MIKRO_ORM_MODULE_OPTIONS,
  MikroOrmModule as BaseDatabaseModule,
  type MikroOrmModuleOptions,
} from "@mikro-orm/nestjs";
import { ConditionalModule } from "@nest-boot/common";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import { HealthCheckModule } from "@nest-boot/health-check";
import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import {
  Inject,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from "@nestjs/common";
import { DiscoveryModule, ModuleRef } from "@nestjs/core";

import { databaseCommands } from "./commands/index.js";
import {
  DATABASE_ASYNC_DRIVER,
  MODULE_OPTIONS_TOKEN,
} from "./database.constants.js";
import { DatabaseHealthIndicator } from "./database.health-indicator.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./database.module-definition.js";
import { DatabaseFeatureRegistry } from "./database-feature.registry.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { closeDatabaseConnection } from "./utils/close-database-connection.util.js";
import { resetDriverProviders } from "./utils/reset-driver-providers.util.js";
import { resolveDatabaseOptions } from "./utils/resolve-database-options.util.js";
import { trackPgliteOwnership } from "./utils/track-pglite-ownership.util.js";

/** Internal singleton core module owning the MikroORM connection and request context fork. */
@Module({
  imports: [
    ConfigModule,
    RequestContextModule,
    DiscoveryModule,
    ConditionalModule.registerWhen(() => HealthCheckModule, {
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: DatabaseModuleOptions) =>
        options?.healthCheck !== false,
    }),
  ],
  providers: [
    DatabaseFeatureRegistry,
    {
      provide: DatabaseHealthIndicator,
      inject: [MikroORM, MODULE_OPTIONS_TOKEN, ModuleRef],
      useFactory: (
        orm: MikroORM,
        options: DatabaseModuleOptions,
        moduleRef: ModuleRef,
      ): DatabaseHealthIndicator | null =>
        options.healthCheck === false
          ? null
          : new DatabaseHealthIndicator(orm, moduleRef),
    },
    ...databaseCommands,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: DatabaseModuleOptions) => options ?? {},
    },
    {
      provide: MIKRO_ORM_MODULE_OPTIONS,
      inject: [
        MODULE_OPTIONS_TOKEN,
        DatabaseFeatureRegistry,
        ConfigService,
        { token: DATABASE_ASYNC_DRIVER, optional: true },
      ],
      useFactory: (
        options: DatabaseModuleOptions,
        registry: DatabaseFeatureRegistry,
        _configService: ConfigService,
        asyncDriver?: DatabaseModuleOptions["driver"],
      ) => resolveDatabaseOptions(options, registry, asyncDriver),
    },
    {
      provide: MikroORM,
      inject: [MIKRO_ORM_MODULE_OPTIONS],
      useFactory: async (resolvedOptions: MikroOrmModuleOptions) => {
        // `DatabaseModuleOptions` omits `registerRequestContext`, `context`, and `forRoutesPath`
        // because request-scoped forks are managed exclusively via `@nest-boot/request-context`.
        // Strip `@mikro-orm/nestjs`-only keys before passing options to `MikroORM.init()`.
        const initOptions: MikroOrmModuleOptions = { ...resolvedOptions };
        delete initOptions.autoLoadEntities;
        delete initOptions.registerRequestContext;
        delete initOptions.forRoutesPath;
        const orm = await MikroORM.init(initOptions as Partial<Options>);
        trackPgliteOwnership(orm);
        return orm;
      },
    },
    {
      provide: EntityManager,
      inject: [MikroORM],
      useFactory: (orm: MikroORM) => orm.em,
    },
  ],
  exports: [
    MODULE_OPTIONS_TOKEN,
    MIKRO_ORM_MODULE_OPTIONS,
    MikroORM,
    EntityManager,
    DatabaseFeatureRegistry,
  ],
})
export class DatabaseCoreModule implements OnModuleInit, OnApplicationShutdown {
  /**
   * Creates a new DatabaseCoreModule instance.
   * @param orm - The MikroORM instance
   * @param options - Nest Boot configuration, including the session factory
   */
  constructor(
    @Inject(MikroORM)
    private readonly orm: MikroORM,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: DatabaseModuleOptions = {},
  ) {}

  /** Registers the MikroORM entity manager fork middleware in the request context. */
  onModuleInit(): void {
    RequestContext.registerMiddleware("database", (ctx, next) => {
      ctx.set(
        EntityManager,
        this.orm.em.fork({
          useContext: true,
          ...(this.options.session ? { session: this.options.session() } : {}),
        }),
      );
      return next();
    });
  }

  /** Closes the MikroORM connection and resets registration storage on shutdown. */
  async onApplicationShutdown(): Promise<void> {
    await closeDatabaseConnection(this.orm);
    BaseDatabaseModule.clearStorage();
    CONTEXT_NAMES.length = 0;
    resetDriverProviders(DatabaseCoreModule);
  }
}
