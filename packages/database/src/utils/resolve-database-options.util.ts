import { EntityManager } from "@mikro-orm/core";
import type { MikroOrmModuleOptions } from "@mikro-orm/nestjs";
import { RequestContext } from "@nest-boot/request-context";
import { Logger } from "@nestjs/common";

import type { DatabaseFeatureRegistry } from "../database-feature.registry.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import { collectRepositoryEntities } from "./collect-repository-entities.util.js";
import { getDatabaseConfig } from "./get-database-config.util.js";
import { getRepositoryEntity } from "./get-repository-entity.util.js";
import { hasExplicitConnectionTarget } from "./has-explicit-connection-target.util.js";
import { loadDefaultConfig } from "./load-default-config.util.js";
import { registerRepositoryBinding } from "./register-repository-binding.util.js";
import { resolveRepositoryEntityKey } from "./resolve-repository-entity-key.util.js";

/**
 * Resolves effective MikroORM configuration by combining environment defaults,
 * explicit root options, and registered feature entities/discovery hooks.
 * @param options - Explicit database module options (defaults to `{}`).
 * @param registry - Feature registry collecting `forFeature` and `forFeatureAsync` entries.
 * @param asyncDriver - Optional top-level `driver` from `DatabaseModule.forRootAsync` used as fallback when no driver is resolved.
 * @returns Resolved MikroORM options object.
 */
export async function resolveDatabaseOptions(
  options: DatabaseModuleOptions,
  registry: DatabaseFeatureRegistry,
  asyncDriver?: DatabaseModuleOptions["driver"],
): Promise<MikroOrmModuleOptions> {
  const ormOptions = { ...options };
  delete ormOptions.session;
  delete ormOptions.healthCheck;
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
    ...(asyncDriver ? { driver: asyncDriver } : {}),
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

  if (options.entities !== undefined && options.entitiesTs === undefined) {
    resolvedOptions.entitiesTs = options.entities;
  }

  const features = await registry.resolve(options.contextName);
  const repositories = features.flatMap(
    (feature) => feature.repositories ?? [],
  );
  const { entitiesToRepositories, repositoryEntities } =
    collectRepositoryEntities(repositories);
  const hooks = features.flatMap(({ discovery }) =>
    discovery?.afterDiscovered ? [discovery] : [],
  );
  if (hooks.length > 0 || repositories.length > 0) {
    const rootDiscovery = resolvedOptions.discovery;
    resolvedOptions.discovery = {
      ...rootDiscovery,
      async afterDiscovered(metadata, platform) {
        const expectedBindings = new Map<
          unknown,
          EntityRepositoryConstructor
        >();
        for (const repository of repositories) {
          const entity = getRepositoryEntity(repository);
          if (!entity) {
            continue;
          }
          const metaKey = resolveRepositoryEntityKey(entity);
          const meta = metadata.has(metaKey)
            ? metadata.find(entity)
            : undefined;
          if (meta) {
            const existing = meta.repository?.() as
              | EntityRepositoryConstructor
              | undefined;
            if (existing && existing !== repository) {
              registerRepositoryBinding(
                entitiesToRepositories,
                entity,
                existing,
              );
            }
            meta.repository = () => repository;
            expectedBindings.set(
              meta.root?.class ?? meta.class ?? entity,
              repository,
            );
          }
        }
        for (const hook of hooks) {
          await hook.afterDiscovered?.(metadata, platform);
        }
        await rootDiscovery?.afterDiscovered?.call(this, metadata, platform);
        for (const [entityKey, repository] of expectedBindings) {
          const metaKey = resolveRepositoryEntityKey(
            entityKey as Parameters<typeof resolveRepositoryEntityKey>[0],
          );
          if (!metadata.has(metaKey)) {
            continue;
          }
          const meta = metadata.find(
            entityKey as Parameters<typeof metadata.find>[0],
          );
          const finalRepository = meta?.repository?.();
          if (finalRepository !== repository) {
            throw new Error(
              `Repository binding for entity "${meta?.className ?? repository.name}" was overwritten with "${finalRepository?.name ?? "default"}" instead of "${repository.name}".`,
            );
          }
        }
      },
    };
  }
  if (resolvedOptions.autoLoadEntities) {
    const contributed = [
      ...features.flatMap((feature) => feature.entities ?? []),
      ...repositoryEntities,
    ];
    resolvedOptions.entities = [
      ...new Set([...(resolvedOptions.entities ?? []), ...contributed]),
    ];
    resolvedOptions.entitiesTs = [
      ...new Set([...(resolvedOptions.entitiesTs ?? []), ...contributed]),
    ];
  }
  return resolvedOptions;
}
