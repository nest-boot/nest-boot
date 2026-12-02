import { EntityManager, MikroORM } from "@mikro-orm/core";
import { MikroOrmModule as BaseDatabaseModule } from "@mikro-orm/nestjs";
import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import {
  type DynamicModule,
  Global,
  Inject,
  Logger,
  Module,
  OnModuleInit,
  Optional,
} from "@nestjs/common";
import { DiscoveryModule } from "@nestjs/core";

import { databaseCommands } from "./commands/index.js";
import {
  DATABASE_FEATURE_REGISTRATION,
  MODULE_OPTIONS_TOKEN,
} from "./database.constants.js";
import { DatabaseHealthIndicator } from "./database.health-indicator.js";
import {
  ASYNC_OPTIONS_TYPE,
  BASE_MODULE_OPTIONS_TOKEN,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./database.module-definition.js";
import { DatabaseFeatureRegistry } from "./database-feature.registry.js";
import { DatabaseFeatureHostModule } from "./database-feature-host.module.js";
import { DatabaseOptionsHostModule } from "./database-options-host.module.js";
import type { DatabaseFeatureRegistration } from "./interfaces/database-feature-registration.interface.js";
import type { DatabaseModuleFeatureAsyncOptions } from "./interfaces/database-module-feature-async-options.interface.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import { createRepositoryProviders } from "./utils/create-repository-providers.util.js";
import { getDatabaseConfig } from "./utils/get-database-config.util.js";
import { hasExplicitConnectionTarget } from "./utils/has-explicit-connection-target.util.js";
import { loadDefaultConfig } from "./utils/load-default-config.util.js";

/**
 * MikroORM integration module with request-scoped entity manager.
 *
 * Wraps `@mikro-orm/nestjs` with automatic environment-based configuration
 * and request context integration for per-request entity manager forking.
 * Automatic `DATABASE_URL` loading is skipped when an explicit URL or
 * host-style connection target is registered, so ambient connection fields
 * cannot be merged into it.
 * Importing `HealthCheckModule` also registers the existing database connection
 * under the `database` health check key using `DatabaseHealthIndicator`.
 */
@Global()
@Module({
  imports: [RequestContextModule, DiscoveryModule],
  providers: [
    DatabaseFeatureRegistry,
    DatabaseHealthIndicator,
    ...databaseCommands,
    {
      provide: MODULE_OPTIONS_TOKEN,
      inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
      useFactory: (options?: DatabaseModuleOptions) => options ?? {},
    },
  ],
  exports: [
    MODULE_OPTIONS_TOKEN,
    DatabaseHealthIndicator,
    DatabaseFeatureRegistry,
  ],
})
export class DatabaseModule
  extends ConfigurableModuleClass
  implements OnModuleInit
{
  /**
   * Registers the DatabaseModule with the given options.
   * @param options - MikroORM configuration options
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE): DynamicModule {
    const optionsModule = this.createOptionsModule(super.forRoot(options));

    return {
      module: DatabaseModule,
      imports: [
        optionsModule,
        this.createRootModule(optionsModule, options.driver),
      ],
    };
  }

  /**
   * Registers the DatabaseModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE,
  ): DynamicModule {
    const optionsModule = this.createOptionsModule(super.forRootAsync(options));

    return {
      module: DatabaseModule,
      imports: [
        optionsModule,
        this.createRootModule(optionsModule, options.driverHint),
      ],
    };
  }

  private static createOptionsModule(
    configurableModule: DynamicModule,
  ): DynamicModule {
    return {
      module: DatabaseOptionsHostModule,
      imports: configurableModule.imports,
      providers: configurableModule.providers,
      exports: [BASE_MODULE_OPTIONS_TOKEN],
    };
  }

  private static createFeatureHostModule() {
    class HostModule extends DatabaseFeatureHostModule {}
    Module({})(HostModule);
    Object.defineProperty(HostModule, "name", {
      value: DatabaseFeatureHostModule.name,
    });
    return HostModule;
  }

  private static createRootModule(
    optionsModule: DynamicModule,
    driver?: DatabaseModuleOptions["driver"],
  ) {
    return BaseDatabaseModule.forRootAsync({
      driver,
      imports: [optionsModule],
      inject: [BASE_MODULE_OPTIONS_TOKEN, DatabaseFeatureRegistry],
      useFactory: async (
        options: DatabaseModuleOptions,
        registry: DatabaseFeatureRegistry,
      ) => {
        const ormOptions = { ...options };
        delete ormOptions.session;
        const logger = new Logger("Database");
        const envOptions = hasExplicitConnectionTarget(options)
          ? loadDefaultConfig()
          : await getDatabaseConfig();

        const resolvedOptions = {
          autoLoadEntities: true,
          registerRequestContext: false,
          context: () => {
            if (RequestContext.isActive()) {
              return RequestContext.get(EntityManager);
            }
          },
          logger: (msg: string) => {
            logger.log(msg);
          },
          ...envOptions,
          ...ormOptions,
          extensions: [
            ...new Set([
              ...(envOptions.extensions ?? []),
              ...(ormOptions.extensions ?? []),
            ]),
          ],
          metadataCache: {
            ...envOptions.metadataCache,
            ...ormOptions.metadataCache,
            enabled:
              ormOptions.metadataCache?.enabled ??
              envOptions.metadataCache?.enabled ??
              false,
          },
          schemaGenerator: {
            ...envOptions.schemaGenerator,
            ...ormOptions.schemaGenerator,
            ignoreSchema: ormOptions.schemaGenerator?.ignoreSchema ??
              envOptions.schemaGenerator?.ignoreSchema ?? ["mastra"],
          },
        };

        if (
          options.entities !== undefined &&
          options.entitiesTs === undefined
        ) {
          resolvedOptions.entitiesTs = options.entities;
        }

        const features = await registry.resolve(options.contextName);
        const hooks = features.flatMap(({ discovery }) =>
          discovery?.afterDiscovered ? [discovery] : [],
        );
        if (hooks.length > 0) {
          const rootDiscovery = resolvedOptions.discovery;
          resolvedOptions.discovery = {
            ...rootDiscovery,
            async afterDiscovered(metadata, platform) {
              for (const hook of hooks) {
                await hook.afterDiscovered?.(metadata, platform);
              }
              await rootDiscovery?.afterDiscovered?.call(
                this,
                metadata,
                platform,
              );
            },
          };
        }
        if (resolvedOptions.autoLoadEntities) {
          const contributed = features.flatMap(
            (feature) => feature.entities ?? [],
          );
          resolvedOptions.entities = [
            ...new Set([...(resolvedOptions.entities ?? []), ...contributed]),
          ];
          resolvedOptions.entitiesTs = [
            ...new Set([...(resolvedOptions.entitiesTs ?? []), ...contributed]),
          ];
        }
        return resolvedOptions;
      },
    });
  }

  /**
   * Creates a new DatabaseModule instance.
   * @param orm - The MikroORM instance
   * @param options - Nest Boot configuration, including the session factory
   */
  constructor(
    @Inject(MikroORM)
    private readonly orm: MikroORM,
    @Inject(MODULE_OPTIONS_TOKEN)
    private readonly options: DatabaseModuleOptions = {},
  ) {
    super();
  }

  /**
   * Registers synchronous feature entities, optional discovery hooks, and entity repositories.
   * @param options - Synchronous feature registration options.
   * @returns Dynamic module contributing the feature and exporting its repositories.
   */
  static forFeature(options: DatabaseModuleFeatureOptions): DynamicModule {
    const { contextName, ...feature } = options;
    const repositoryProviders = createRepositoryProviders(
      feature.entities ?? [],
      contextName,
    );
    const registration: DatabaseFeatureRegistration = {
      contextName: contextName ?? "default",
      resolve: () => feature,
    };

    return {
      module: this.createFeatureHostModule(),
      providers: [
        { provide: DATABASE_FEATURE_REGISTRATION, useValue: registration },
        ...repositoryProviders,
      ],
      exports: repositoryProviders,
    };
  }

  /**
   * Registers feature entities and optional discovery hooks from asynchronous configuration before ORM initialization.
   * @param options - Asynchronous feature registration options.
   * @returns Dynamic module contributing the deferred feature registration.
   */
  static forFeatureAsync(
    options: DatabaseModuleFeatureAsyncOptions,
  ): DynamicModule {
    class FeatureFactoryHost {
      private readonly args: unknown[];

      constructor(...args: unknown[]) {
        this.args = args;
      }

      create() {
        return options.useFactory(...this.args);
      }
    }

    // Nest resolves factory parameters through the feature's imports before ORM initialization.
    for (const [index, dependency] of (options.inject ?? []).entries()) {
      const isOptionalObject =
        typeof dependency === "object" && "token" in dependency;
      Inject(isOptionalObject ? dependency.token : dependency)(
        FeatureFactoryHost,
        undefined,
        index,
      );
      if (isOptionalObject && dependency.optional) {
        Optional()(FeatureFactoryHost, undefined, index);
      }
    }

    const registration: DatabaseFeatureRegistration = {
      contextName: options.contextName ?? "default",
      resolve: async (moduleRef) =>
        await (await moduleRef.create(FeatureFactoryHost)).create(),
    };

    return {
      module: this.createFeatureHostModule(),
      imports: options.imports,
      providers: [
        { provide: DATABASE_FEATURE_REGISTRATION, useValue: registration },
      ],
    };
  }

  /**
   * Registers MikroORM middleware for the module.
   * @param args - forMiddleware arguments
   * @returns Dynamic module configuration
   */
  static forMiddleware(
    ...args: Parameters<typeof BaseDatabaseModule.forMiddleware>
  ) {
    return BaseDatabaseModule.forMiddleware(...args);
  }

  /**
   * Clears the MikroORM metadata storage.
   * @param args - clearStorage arguments
   * @returns Result of clearing the base module's registration storage.
   */
  static clearStorage(
    ...args: Parameters<typeof BaseDatabaseModule.clearStorage>
  ) {
    // eslint-disable-next-line @typescript-eslint/no-confusing-void-expression
    return BaseDatabaseModule.clearStorage(...args);
  }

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
}
