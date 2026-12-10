import { MikroOrmModule as BaseDatabaseModule } from "@mikro-orm/nestjs";
import { type DynamicModule, Inject, Module, Optional } from "@nestjs/common";

import {
  DATABASE_ASYNC_DRIVER,
  DATABASE_FEATURE_REGISTRATION,
} from "./database.constants.js";
import {
  ASYNC_OPTIONS_TYPE,
  ConfigurableModuleClass,
  OPTIONS_TYPE,
} from "./database.module-definition.js";
import { DatabaseCoreModule } from "./database-core.module.js";
import { DatabaseFeatureHostModule } from "./database-feature-host.module.js";
import type { DatabaseFeatureRegistration } from "./interfaces/database-feature-registration.interface.js";
import type { DatabaseModuleFeatureAsyncOptions } from "./interfaces/database-module-feature-async-options.interface.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";
import type { DatabaseModuleOptions } from "./types/database-module-options.type.js";
import type { EntityRepositoryConstructor } from "./types/entity-repository-constructor.type.js";
import { createRepositoryProviders } from "./utils/create-repository-providers.util.js";
import { getRepositoryEntity } from "./utils/get-repository-entity.util.js";
import { registerDriverProviders } from "./utils/register-driver-providers.util.js";

/**
 * MikroORM integration module with request-scoped entity manager.
 *
 * Import `DatabaseModule` directly (or register features via `DatabaseModule.forFeature`)
 * to connect using `DATABASE_URL`, or use `DatabaseModule.forRoot` /
 * `DatabaseModule.forRootAsync` to override preset options.
 */
@Module({
  imports: [DatabaseCoreModule],
  exports: [DatabaseCoreModule],
})
export class DatabaseModule extends ConfigurableModuleClass {
  /**
   * Registers the DatabaseModule with the given options.
   * @param options - MikroORM configuration options
   * @returns Dynamic module configuration
   */
  static override forRoot(options: typeof OPTIONS_TYPE = {}): DynamicModule {
    const dynamicModule = super.forRoot(options);
    const driverProviders = registerDriverProviders(
      DatabaseCoreModule,
      options.driver,
    );

    return {
      ...dynamicModule,
      providers: [
        ...(dynamicModule.providers ?? []),
        ...driverProviders.providers,
      ],
      exports: [...(dynamicModule.exports ?? []), ...driverProviders.exports],
    };
  }

  /**
   * Registers the DatabaseModule asynchronously with factory functions.
   * @param options - Async configuration options
   * @returns Dynamic module configuration
   */
  static override forRootAsync(
    options: typeof ASYNC_OPTIONS_TYPE & {
      driver?: DatabaseModuleOptions["driver"];
    },
  ): DynamicModule {
    const { driver, ...asyncOptions } = options;
    const dynamicModule = super.forRootAsync(asyncOptions);
    const driverProviders = registerDriverProviders(DatabaseCoreModule, driver);
    const hostModule = dynamicModule.imports?.[0] as DynamicModule | undefined;

    return {
      ...dynamicModule,
      ...(driver && hostModule
        ? {
            imports: [
              {
                ...hostModule,
                providers: [
                  ...(hostModule.providers ?? []),
                  { provide: DATABASE_ASYNC_DRIVER, useValue: driver },
                ],
                exports: [...(hostModule.exports ?? []), DATABASE_ASYNC_DRIVER],
              },
              ...(dynamicModule.imports?.slice(1) ?? []),
            ],
          }
        : {}),
      providers: [
        ...(dynamicModule.providers ?? []),
        ...driverProviders.providers,
      ],
      exports: [...(dynamicModule.exports ?? []), ...driverProviders.exports],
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

  private static inferRepositoryEntities(
    repositories: readonly EntityRepositoryConstructor[],
  ) {
    return repositories.map((repository) => {
      const entity = getRepositoryEntity(repository);
      if (!entity) {
        throw new Error(
          `Repository "${repository.name}" must be decorated with @Repository(Entity).`,
        );
      }
      return entity;
    });
  }

  /**
   * Registers synchronous feature entities, optional discovery hooks, and entity repositories.
   * @param options - Synchronous feature registration options.
   * @returns Dynamic module exporting DatabaseModule and the registered repositories.
   */
  static forFeature(options: DatabaseModuleFeatureOptions): DynamicModule {
    const { contextName, ...feature } = options;
    const repositories = feature.repositories ?? [];
    const inferredEntities = this.inferRepositoryEntities(repositories);
    const entities = [
      ...new Set([...(feature.entities ?? []), ...inferredEntities]),
    ];
    const repositoryProviders = createRepositoryProviders(
      entities,
      repositories,
      contextName,
    );
    const registration: DatabaseFeatureRegistration = {
      contextName: contextName ?? "default",
      resolve: () => ({
        ...feature,
        entities,
        repositories,
      }),
    };

    return {
      module: this.createFeatureHostModule(),
      imports: [DatabaseModule],
      providers: [
        { provide: DATABASE_FEATURE_REGISTRATION, useValue: registration },
        ...repositoryProviders,
      ],
      exports: [DatabaseModule, ...repositoryProviders],
    };
  }

  /**
   * Registers feature entities and optional discovery hooks from asynchronous configuration before ORM initialization.
   * @param options - Asynchronous feature registration options.
   * @returns Dynamic module exporting DatabaseModule and the statically registered repositories.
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

    const repositories = options.repositories ?? [];
    const inferredEntities = this.inferRepositoryEntities(repositories);
    const repositoryProviders = createRepositoryProviders(
      inferredEntities,
      repositories,
      options.contextName,
    );
    const registration: DatabaseFeatureRegistration = {
      contextName: options.contextName ?? "default",
      resolve: async (moduleRef) => {
        const resolved = await (
          await moduleRef.create(FeatureFactoryHost)
        ).create();
        if (
          "repositories" in resolved &&
          (resolved as { repositories?: unknown }).repositories !== undefined
        ) {
          throw new Error(
            "DatabaseModule.forFeatureAsync() does not support returning repositories from useFactory; declare repositories at the top level of forFeatureAsync({ repositories }).",
          );
        }
        if (repositories.length === 0) {
          return resolved;
        }
        return {
          ...resolved,
          entities: [
            ...new Set([...(resolved.entities ?? []), ...inferredEntities]),
          ],
          repositories,
        };
      },
    };

    return {
      module: this.createFeatureHostModule(),
      imports: [DatabaseModule, ...(options.imports ?? [])],
      providers: [
        { provide: DATABASE_FEATURE_REGISTRATION, useValue: registration },
        ...repositoryProviders,
      ],
      exports: [DatabaseModule, ...repositoryProviders],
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
}
