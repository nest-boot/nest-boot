import { EntityManager } from "@mikro-orm/core";
import type { MikroOrmModuleOptions } from "@mikro-orm/nestjs";
import type { ConfigService } from "@nest-boot/config";
import { RequestContext } from "@nest-boot/request-context";
import { Logger } from "@nestjs/common";

import type { DatabaseFeatureRegistry } from "../database-feature.registry.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";
import { collectRepositoryEntities } from "./collect-repository-entities.util.js";
import { getDatabaseConfig } from "./get-database-config.util.js";
import { getRepositoryEntity } from "./get-repository-entity.util.js";
import { hasExplicitConnectionTarget } from "./has-explicit-connection-target.util.js";
import { loadDefaultConfig } from "./load-default-config.util.js";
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
  registry: DatabaseFeatureRegistry,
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
    ? loadDefaultConfig()
    : await getDatabaseConfig(configService);
  const logger = new Logger("Database");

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

  if (
    rawOptions.entities !== undefined &&
    rawOptions.entitiesTs === undefined
  ) {
    resolvedOptions.entitiesTs = rawOptions.entities;
  }

  const features = await registry.resolve(rawOptions.contextName);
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
          RepositoryEntity,
          EntityRepositoryConstructor
        >();
        for (const repository of repositories) {
          const entity = getRepositoryEntity(repository);
          if (!entity) {
            continue;
          }
          const meta = metadata.has(entity) ? metadata.find(entity) : undefined;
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
            expectedBindings.set(entity, repository);
          }
        }
        for (const hook of hooks) {
          await hook.afterDiscovered?.(metadata, platform);
        }
        await rootDiscovery?.afterDiscovered?.call(this, metadata, platform);
        for (const [entity, repository] of expectedBindings) {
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
