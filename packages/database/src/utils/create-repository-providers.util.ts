import { EntityManager, EntitySchema, MetadataStorage } from "@mikro-orm/core";
import { getEntityManagerToken } from "@mikro-orm/nestjs";
import type { Provider } from "@nestjs/common";

import { BaseEntity } from "../entities/base.entity.js";
import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";
import { collectRepositoryEntities } from "./collect-repository-entities.util.js";
import { getRepositoryEntity } from "./get-repository-entity.util.js";
import { registerRepositoryBinding } from "./register-repository-binding.util.js";

/**
 * Creates Nest providers for custom MikroORM entity repositories.
 * @param entities - Entities registered by the feature module.
 * @param repositories - Custom repository classes decorated with `@Repository`.
 * @param contextName - Optional database connection name.
 * @returns Repository factory providers bound to the target EntityManager.
 */
export function createRepositoryProviders(
  entities: NonNullable<DatabaseModuleOptions["entities"]>,
  repositories: readonly EntityRepositoryConstructor[] = [],
  contextName?: string,
): Provider[] {
  const metadata = Object.values(MetadataStorage.getMetadata());
  const entityManagerToken = contextName
    ? getEntityManagerToken(contextName)
    : EntityManager;
  const providers: Provider[] = [];
  const registered = new Set<EntityRepositoryConstructor>();
  const { entitiesToRepositories } = collectRepositoryEntities(repositories);

  for (const repository of repositories) {
    const entity = getRepositoryEntity(repository);
    if (!entity || registered.has(repository)) {
      continue;
    }
    registered.add(repository);
    providers.push({
      // Custom repositories intentionally bind to their class token for direct constructor DI;
      // modules targeting separate named connections declare connection-specific subclasses.
      provide: repository,
      useFactory: (em: EntityManager) =>
        // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Internal provider factory bridging NestJS DI to MikroORM.
        em.getRepository(entity),
      inject: [entityManagerToken],
    });
  }

  for (const entity of entities) {
    if (typeof entity === "string") {
      continue;
    }
    const meta = EntitySchema.is(entity)
      ? entity.meta
      : ((typeof entity === "function"
          ? EntitySchema.REGISTRY.get(entity)?.meta
          : undefined) ?? metadata.find((entry) => entry.class === entity));
    const repository = meta?.repository;
    if (repository) {
      const repositoryClass = repository() as EntityRepositoryConstructor;
      if (
        typeof entity === "function" &&
        (entity === BaseEntity || entity.prototype instanceof BaseEntity)
      ) {
        registerRepositoryBinding(
          entitiesToRepositories,
          entity as RepositoryEntity,
          repositoryClass,
        );
      }
      if (!registered.has(repositoryClass)) {
        registered.add(repositoryClass);
        providers.push({
          provide: repositoryClass,
          useFactory: (em: EntityManager) =>
            // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Internal provider factory bridging NestJS DI to MikroORM.
            em.getRepository(entity),
          inject: [entityManagerToken],
        });
      }
    }
  }

  return providers;
}
