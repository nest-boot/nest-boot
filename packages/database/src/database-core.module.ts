import { EntityManager, MikroORM, type Options } from "@mikro-orm/core";
import {
  CONTEXT_NAMES,
  MIKRO_ORM_MODULE_OPTIONS,
  MikroOrmModule as BaseDatabaseModule,
  type MikroOrmModuleOptions,
} from "@mikro-orm/nestjs";
import { ConfigModule, ConfigService } from "@nest-boot/config";
import {
  HealthCheckModule,
  HealthCheckRegistry,
} from "@nest-boot/health-check";
import {
  RequestContextMiddlewareManager,
  RequestContextModule,
} from "@nest-boot/request-context";
import { Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { databaseCommands } from "./commands/index.js";
import {
  BASE_MODULE_OPTIONS_TOKEN,
  DATABASE_ASYNC_DRIVER,
  DATABASE_ENTITY_MANAGER,
  DATABASE_ORM,
  MODULE_OPTIONS_TOKEN,
} from "./database.constants.js";
import { DatabaseHealthIndicator } from "./database.health-indicator.js";
import { DatabaseFeatureRegistry } from "./database-feature.registry.js";
import { DatabaseSession } from "./database-session.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { closeDatabaseConnection } from "./utils/close-database-connection.util.js";
import { resolveDatabaseOptions } from "./utils/resolve-database-options.util.js";
import { trackPgliteOwnership } from "./utils/track-pglite-ownership.util.js";

/** Internal singleton core module owning the MikroORM connection and request context fork. */
@Module({
  imports: [
    ConfigModule,
    RequestContextModule,
    DiscoveryModule,
    HealthCheckModule,
  ],
  providers: [
    DatabaseFeatureRegistry,
    {
      provide: DatabaseHealthIndicator,
      inject: [MikroORM, MODULE_OPTIONS_TOKEN, HealthCheckRegistry],
      useFactory: (
        orm: MikroORM,
        options: DatabaseModuleOptions,
        healthCheckRegistry: HealthCheckRegistry,
      ): DatabaseHealthIndicator | null =>
        options.healthCheck === false
          ? null
          : new DatabaseHealthIndicator(orm, healthCheckRegistry),
    },
    ...databaseCommands,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: DatabaseModuleOptions): DatabaseModuleOptions => ({
        ...options,
        healthCheck: options?.healthCheck ?? true,
      }),
    },
    {
      provide: MIKRO_ORM_MODULE_OPTIONS,
      inject: [
        MODULE_OPTIONS_TOKEN,
        DatabaseFeatureRegistry,
        ConfigService,
        { token: DATABASE_ASYNC_DRIVER, optional: true },
      ],
      useFactory: resolveDatabaseOptions,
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
    // Driver aliases must resolve these providers even when async imports export the same class tokens.
    { provide: DATABASE_ORM, useExisting: MikroORM },
    { provide: DATABASE_ENTITY_MANAGER, useExisting: EntityManager },
  ],
  exports: [
    MIKRO_ORM_MODULE_OPTIONS,
    MikroORM,
    EntityManager,
    DATABASE_ORM,
    DATABASE_ENTITY_MANAGER,
    DatabaseFeatureRegistry,
  ],
})
export class DatabaseCoreModule implements OnApplicationShutdown {
  /**
   * Creates a new DatabaseCoreModule instance.
   * @param orm - The MikroORM instance
   * @param requestContextMiddlewareManager - Application context middleware.
   * @param options - Nest Boot configuration, including the session factory
   */
  constructor(
    @Inject(MikroORM)
    private readonly orm: MikroORM,
    requestContextMiddlewareManager: RequestContextMiddlewareManager,
    @Inject(MODULE_OPTIONS_TOKEN)
    options: DatabaseModuleOptions,
  ) {
    requestContextMiddlewareManager.use("database", (ctx, next) => {
      const session = DatabaseSession.forFork(options.session?.());
      ctx.set(
        EntityManager,
        orm.em.fork({
          useContext: true,
          ...(session || options.session ? { session } : {}),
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
  }
}
