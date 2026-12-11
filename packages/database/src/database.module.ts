import { MikroOrmModule as BaseDatabaseModule } from "@mikro-orm/nestjs";
import { type DynamicModule, Inject, Module, Optional } from "@nestjs/common";

import { DATABASE_FEATURE_REGISTRATION } from "./database.constants.js";
import { ConfigurableModuleClass } from "./database.module-definition.js";
import { DatabaseCoreModule } from "./database-core.module.js";
import type { DatabaseFeatureRegistration } from "./interfaces/database-feature-registration.interface.js";
import type { DatabaseModuleFeatureAsyncOptions } from "./interfaces/database-module-feature-async-options.interface.js";
import type { DatabaseModuleFeatureOptions } from "./interfaces/database-module-feature-options.interface.js";
import { createRepositoryProviders } from "./utils/create-repository-providers.util.js";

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
  private static createFeatureHostModule() {
    @Module({})
    class DatabaseFeatureHostModule {}
    return DatabaseFeatureHostModule;
  }

  /**
   * Registers feature entities and optional discovery hooks.
   * @param options - Synchronous feature registration options.
   * @returns Dynamic module exporting DatabaseModule and entity-defined providers.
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
   * @returns Dynamic module exporting DatabaseModule.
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
      resolve: async (moduleRef) => {
        const factory = await moduleRef.create(FeatureFactoryHost);
        return await factory.create();
      },
    };

    return {
      module: this.createFeatureHostModule(),
      imports: [DatabaseModule, ...(options.imports ?? [])],
      providers: [
        { provide: DATABASE_FEATURE_REGISTRATION, useValue: registration },
      ],
      exports: [DatabaseModule],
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
