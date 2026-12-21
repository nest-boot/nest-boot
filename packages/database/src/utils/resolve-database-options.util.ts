import { EntityManager } from "@mikro-orm/core";
import type { MikroOrmModuleOptions } from "@mikro-orm/nestjs";
import type { ConfigService } from "@nest-boot/config";
import { RequestContext } from "@nest-boot/request-context";
import { Logger } from "@nestjs/common";

import { AUTO_LOAD_REPOSITORY_ENTITY } from "../database.constants.js";
import type { DatabaseFeatureRegistry } from "../database-feature.registry.js";
import { DatabaseLogger } from "../database-logger.js";
import { PostgreSqlSchemaGenerator } from "../schema-generators/postgre-sql.schema-generator.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import { getDatabaseConfig } from "./get-database-config.util.js";
import { hasExplicitConnectionTarget } from "./has-explicit-connection-target.util.js";
import { loadDefaultConfig } from "./load-default-config.util.js";
import { primaryKeyDiscovery } from "./primary-key-discovery.util.js";
import { registerRepositoryBinding } from "./register-repository-binding.util.js";

/**
 * Resolves effective MikroORM configuration by combining `ConfigService` defaults,
 * root `DatabaseModuleOptions`, optional async driver fallback, and registered feature entries.
 * @param options - Root database module options.
 * @param registry - Feature registry collecting `forFeature` and `forFeatureAsync` entries.
 * @param configService - Nest Boot ConfigService instance.
 * @param asyncDriver - Optional top-level `driver` from `DatabaseModule.forRootAsync`.
 * @returns Resolved MikroORM options object.
 */
export async function resolveDatabaseOptions(
  options: DatabaseModuleOptions | undefined,
  registry: Pick<DatabaseFeatureRegistry, "resolve" | "getRepositoryBindings">,
  configService: ConfigService,
  asyncDriver?: DatabaseModuleOptions["driver"],
): Promise<MikroOrmModuleOptions> {
  const rawOptions = { ...options };
  if (
    "subscribers" in rawOptions &&
    (rawOptions as { subscribers?: unknown }).subscribers !== undefined
  ) {
    throw new Error(
      'DatabaseModuleOptions does not support "subscribers". Register EventSubscriber classes as @Injectable() providers in their owning module and call em.getEventManager().registerSubscriber(this) in the constructor.',
    );
  }
  delete (rawOptions as { subscribers?: unknown }).subscribers;
  delete rawOptions.session;
  delete rawOptions.healthCheck;
  const envOptions = hasExplicitConnectionTarget(rawOptions)
    ? loadDefaultConfig(configService.isDebug)
    : await getDatabaseConfig(configService);
  const logger = new Logger("Database");
  const useDatabaseLogger = !rawOptions.logger && !rawOptions.loggerFactory;

  const features = await registry.resolve(rawOptions.contextName);
  const migrationLists = features
    .map((feature) => feature.migrations)
    .filter((list) => list !== undefined);
  const resolvedOptions: MikroOrmModuleOptions = {
    ...(asyncDriver ? { driver: asyncDriver } : {}),
    ...envOptions,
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
    ...rawOptions,
    debug: rawOptions.debug ?? envOptions.debug,
    slowQueryThreshold:
      rawOptions.slowQueryThreshold ?? envOptions.slowQueryThreshold,
    loggerFactory: useDatabaseLogger
      ? (options) => new DatabaseLogger(options, logger)
      : rawOptions.loggerFactory,
    migrations: {
      ...envOptions.migrations,
      ...rawOptions.migrations,
      // Only an explicit glob without a registered list enables file discovery.
      migrationsList:
        rawOptions.migrations?.glob && !migrationLists.length
          ? undefined
          : migrationLists.flat(),
    },
    extensions: [
      ...new Set([
        ...(envOptions.extensions ?? []),
        ...(rawOptions.extensions ?? []),
      ]),
    ],
    metadataCache: {
      ...envOptions.metadataCache,
      ...rawOptions.metadataCache,
      enabled:
        rawOptions.metadataCache?.enabled ??
        envOptions.metadataCache?.enabled ??
        false,
    },
    schemaGenerator: {
      ...envOptions.schemaGenerator,
      ...rawOptions.schemaGenerator,
      ignoreSchema: rawOptions.schemaGenerator?.ignoreSchema ??
        envOptions.schemaGenerator?.ignoreSchema ?? ["mastra"],
    },
  };

  // Drivers are optional dependencies. Check base classes too, without loading
  // the other driver. Later application extensions take precedence.
  for (
    let driver: object | null | undefined = resolvedOptions.driver;
    typeof driver === "function";
    driver = Reflect.getPrototypeOf(driver)
  ) {
    if (driver.name === "PgliteDriver") {
      const { PgliteSchemaGenerator } =
        await import("../schema-generators/pglite.schema-generator.js");
      resolvedOptions.extensions?.unshift(PgliteSchemaGenerator);
      break;
    }
    if (driver.name === "PostgreSqlDriver") {
      resolvedOptions.extensions?.unshift(PostgreSqlSchemaGenerator);
      break;
    }
  }

  const configureKey = primaryKeyDiscovery(features);
  const bindings = registry.getRepositoryBindings();
  const hooks = features.flatMap(({ discovery }) =>
    discovery?.onMetadata || discovery?.afterDiscovered ? [discovery] : [],
  );
  const logDiscovery = useDatabaseLogger && resolvedOptions.debug;
  if (configureKey || hooks.length > 0 || bindings.size > 0 || logDiscovery) {
    const rootDiscovery = resolvedOptions.discovery;
    resolvedOptions.discovery = {
      ...rootDiscovery,
      async onMetadata(meta, platform) {
        configureKey?.(meta);
        for (const hook of hooks) {
          await hook.onMetadata?.(meta, platform);
        }
        await rootDiscovery?.onMetadata?.call(this, meta, platform);
      },
      async afterDiscovered(metadata, platform) {
        for (const [entity, repository] of bindings) {
          const meta = metadata.has(entity) ? metadata.find(entity) : undefined;
          if (meta) {
            const existing = meta.repository?.();
            if (existing && existing !== repository) {
              registerRepositoryBinding(
                bindings,
                entity,
                existing as typeof repository,
              );
            }
            meta.repository = () => repository;
          }
        }
        for (const hook of hooks) {
          await hook.afterDiscovered?.(metadata, platform);
        }
        await rootDiscovery?.afterDiscovered?.call(this, metadata, platform);
        for (const [entity, repository] of bindings) {
          if (!metadata.has(entity)) {
            continue;
          }
          const meta = metadata.find(entity);
          const finalRepository = meta?.repository?.();
          if (finalRepository !== repository) {
            throw new Error(
              `Repository binding for entity "${meta?.className ?? repository.name}" was overwritten with "${finalRepository?.name ?? "default"}" instead of "${repository.name}".`,
            );
          }
        }
        if (logDiscovery) {
          const entities = Array.from(metadata, (meta) => meta.className);
          logger.log("Entity discovery completed", {
            entityCount: entities.length,
            entities,
          });
        }
      },
    };
  }
  if (resolvedOptions.autoLoadEntities) {
    const contributed = [
      ...features.flatMap((feature) => feature.entities ?? []),
      ...Array.from(bindings)
        .filter(
          ([, repo]) =>
            Reflect.get(repo, AUTO_LOAD_REPOSITORY_ENTITY) !== false,
        )
        .map(([entity]) => entity),
    ];
    resolvedOptions.entities = [
      ...new Set([...(resolvedOptions.entities ?? []), ...contributed]),
    ];
    // MikroORM uses entities in both modes unless a TypeScript override exists.
    if (resolvedOptions.entitiesTs?.length) {
      resolvedOptions.entitiesTs = [
        ...new Set([...resolvedOptions.entitiesTs, ...contributed]),
      ];
    }
  }
  return resolvedOptions;
}
