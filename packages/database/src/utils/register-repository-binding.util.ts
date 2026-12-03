import { EntitySchema } from "@mikro-orm/core";

import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";
import { resolveRepositoryEntityKey } from "./resolve-repository-entity-key.util.js";

/**
 * Registers a repository binding into `entitiesToRepositories` and rejects conflicting classes
 * targeting the same entity within the same registration or database connection.
 * @param entitiesToRepositories - Accumulated mapping of canonical entity keys to repository classes.
 * @param entity - Entity target for the repository.
 * @param repository - Custom repository class bound to `entity`.
 * @throws {Error} When a different repository class is already registered for `entity`.
 */
export function registerRepositoryBinding(
  entitiesToRepositories: Map<unknown, EntityRepositoryConstructor>,
  entity: RepositoryEntity,
  repository: EntityRepositoryConstructor,
): void {
  const key = resolveRepositoryEntityKey(entity);
  const existing = entitiesToRepositories.get(key);
  if (existing && existing !== repository) {
    const entityName = EntitySchema.is(entity)
      ? (entity.meta.className ?? entity.meta.class?.name ?? "EntitySchema")
      : typeof entity === "function"
        ? entity.name
        : typeof entity === "string"
          ? entity
          : "EntitySchema";
    throw new Error(
      `Multiple repositories registered for entity "${entityName}": "${existing.name}" and "${repository.name}".`,
    );
  }
  entitiesToRepositories.set(key, repository);
}
