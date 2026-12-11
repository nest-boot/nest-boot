import { EntityManager, EntitySchema, MetadataStorage } from "@mikro-orm/core";
import { getEntityManagerToken } from "@mikro-orm/nestjs";
import type { Provider } from "@nestjs/common";

import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";

/**
 * Creates Nest providers for repositories declared in MikroORM entity metadata.
 * @param entities - Entities registered by the feature module.
 * @param contextName - Optional database connection name.
 * @returns Repository factory providers bound to the target EntityManager.
 */
export function createRepositoryProviders(
  entities: NonNullable<DatabaseModuleOptions["entities"]>,
  contextName?: string,
): Provider[] {
  const metadata = Object.values(MetadataStorage.getMetadata());
  const entityManagerToken = contextName
    ? getEntityManagerToken(contextName)
    : EntityManager;
  const providers: Provider[] = [];
  const registered = new Set<EntityRepositoryConstructor>();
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
