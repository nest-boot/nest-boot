import { EntityManager, EntitySchema, MetadataStorage } from "@mikro-orm/core";
import { getEntityManagerToken, getRepositoryToken } from "@mikro-orm/nestjs";
import type { Provider } from "@nestjs/common";

import type { DatabaseModuleOptions } from "../types/database-module-options.type.js";

/**
 * Creates Nest providers for standard and custom MikroORM entity repositories.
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

  for (const entity of entities) {
    if (typeof entity === "string") {
      continue;
    }
    const meta =
      entity instanceof EntitySchema
        ? entity.meta
        : ((typeof entity === "function"
            ? EntitySchema.REGISTRY.get(entity)?.meta
            : undefined) ?? metadata.find((entry) => entry.class === entity));
    const repository = meta?.repository;
    if (repository) {
      providers.push({
        provide: repository(),
        useFactory: (em: EntityManager) => em.getRepository(entity),
        inject: [entityManagerToken],
      });
    }
    providers.push({
      provide: getRepositoryToken(entity, contextName),
      useFactory: (em: EntityManager) => em.getRepository(entity),
      inject: [entityManagerToken],
    });
  }

  return providers;
}
