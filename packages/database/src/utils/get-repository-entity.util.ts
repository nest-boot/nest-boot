import { REPOSITORY_ENTITY_METADATA } from "../database.constants.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";

/**
 * Reads the target entity associated with a repository via `@Repository(Entity)`.
 * @param repository - Repository class decorated with `@Repository`.
 * @returns The associated entity class or schema, or undefined when undecorated.
 */
export function getRepositoryEntity(
  repository: EntityRepositoryConstructor,
): RepositoryEntity | undefined {
  return (
    repository as unknown as Record<symbol, RepositoryEntity | undefined>
  )[REPOSITORY_ENTITY_METADATA];
}
