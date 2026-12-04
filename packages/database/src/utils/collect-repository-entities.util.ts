import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";
import { getRepositoryEntity } from "./get-repository-entity.util.js";
import { registerRepositoryBinding } from "./register-repository-binding.util.js";

/**
 * Resolves decorated target entities for custom repository classes and checks for conflicting
 * repository registrations targeting the same entity.
 * @param repositories - Custom repository classes decorated with `@Repository(Entity)`.
 * @returns Deduped entity mapping and ordered entity list inferred from `repositories`.
 * @throws {Error} When a repository lacks `@Repository(Entity)` or conflicts with another repository.
 */
export function collectRepositoryEntities(
  repositories: readonly EntityRepositoryConstructor[],
): {
  entitiesToRepositories: Map<RepositoryEntity, EntityRepositoryConstructor>;
  repositoryEntities: RepositoryEntity[];
} {
  const entitiesToRepositories = new Map<
    RepositoryEntity,
    EntityRepositoryConstructor
  >();
  const repositoryEntities: RepositoryEntity[] = [];

  for (const repository of repositories) {
    const entity = getRepositoryEntity(repository);
    if (!entity) {
      throw new Error(
        `Repository "${repository.name}" must be decorated with @Repository(Entity).`,
      );
    }
    registerRepositoryBinding(entitiesToRepositories, entity, repository);
    repositoryEntities.push(entity);
  }

  return { entitiesToRepositories, repositoryEntities };
}
