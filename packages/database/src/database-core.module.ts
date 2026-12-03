import { EntityManager, MikroORM, type Options } from "@mikro-orm/core";
import {
  CONTEXT_NAMES,
  MIKRO_ORM_MODULE_OPTIONS,
  MikroOrmModule as BaseDatabaseModule,
  type MikroOrmModuleOptions,
} from "@mikro-orm/nestjs";
import {
  EntityManager as SqlEntityManager,
  MikroORM as SqlMikroORM,
} from "@mikro-orm/sql";
import { ConfigModule, ConfigService } from "@nest-boot/config";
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
import { DiscoveryModule } from "@nestjs/core";

import { databaseCommands } from "./commands/index.js";
import { MODULE_OPTIONS_TOKEN } from "./database.constants.js";
import { DatabaseHealthIndicator } from "./database.health-indicator.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./database.module-definition.js";
import { DatabaseFeatureRegistry } from "./database-feature.registry.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { resolveDatabaseOptions } from "./utils/resolve-database-options.util.js";

/** Internal singleton core module owning the MikroORM connection and request context fork. */
@Module({
  imports: [ConfigModule, RequestContextModule, DiscoveryModule],
  providers: [
    DatabaseFeatureRegistry,
    DatabaseHealthIndicator,
    ...databaseCommands,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: DatabaseModuleOptions) => options ?? {},
    },
    {
      provide: MIKRO_ORM_MODULE_OPTIONS,
      inject: [MODULE_OPTIONS_TOKEN, DatabaseFeatureRegistry, ConfigService],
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
        return await MikroORM.init(initOptions as Partial<Options>);
      },
    },
    {
      provide: EntityManager,
      inject: [MikroORM],
      useFactory: (orm: MikroORM) => orm.em,
    },
    {
      provide: SqlMikroORM,
      inject: [MikroORM],
      useFactory: (orm: MikroORM) => orm,
    },
    {
      provide: SqlEntityManager,
      inject: [EntityManager],
      useFactory: (em: EntityManager) => em,
    },
  ],
  exports: [
    MODULE_OPTIONS_TOKEN,
    MIKRO_ORM_MODULE_OPTIONS,
    MikroORM,
    EntityManager,
    SqlMikroORM,
    SqlEntityManager,
    DatabaseHealthIndicator,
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
    await this.orm.close();
    BaseDatabaseModule.clearStorage();
    CONTEXT_NAMES.length = 0;
  }
}
