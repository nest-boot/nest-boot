import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";

/**
 * Registers a repository binding into `entitiesToRepositories` and rejects conflicting classes
 * targeting the same entity within the same registration or database connection.
 * @param entitiesToRepositories - Accumulated mapping of entity constructors to repository classes.
 * @param entity - `BaseEntity` target for the repository.
 * @param repository - Custom repository class bound to `entity`.
 * @throws {Error} When a different repository class is already registered for `entity`.
 */
export function registerRepositoryBinding(
  entitiesToRepositories: Map<RepositoryEntity, EntityRepositoryConstructor>,
  entity: RepositoryEntity,
  repository: EntityRepositoryConstructor,
): void {
  const existing = entitiesToRepositories.get(entity);
  if (existing && existing !== repository) {
    throw new Error(
      `Multiple repositories registered for entity "${entity.name || "BaseEntity"}": "${existing.name}" and "${repository.name}".`,
    );
  }
  entitiesToRepositories.set(entity, repository);
}
