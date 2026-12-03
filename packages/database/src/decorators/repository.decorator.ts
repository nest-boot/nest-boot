import { REPOSITORY_ENTITY_METADATA } from "../database.constants.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";

/**
 * Associates a custom {@link EntityRepository} subclass with its target entity.
 * @template Entity - Entity managed by the decorated repository.
 * @param entity - Entity class or schema managed by this repository.
 * @returns Class decorator binding the repository to the entity.
 */
export function Repository<Entity extends object>(
  entity: RepositoryEntity<Entity>,
): (target: EntityRepositoryConstructor<Entity>) => void {
  return (target) => {
    Object.defineProperty(target, REPOSITORY_ENTITY_METADATA, {
      value: entity,
      configurable: false,
      enumerable: false,
      writable: false,
    });
  };
}
