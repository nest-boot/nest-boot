import { REPOSITORY_ENTITY_METADATA } from "../database.constants.js";
import { BaseEntity } from "../entities/base.entity.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";

/**
 * Associates a custom {@link EntityRepository} subclass with its target {@link BaseEntity} class.
 * @template Entity - `BaseEntity` subclass managed by the decorated repository.
 * @param entity - `BaseEntity` subclass managed by this repository.
 * @returns Class decorator binding the repository to the entity.
 * @throws {TypeError} When `entity` does not extend `BaseEntity`.
 */
export function Repository<Entity extends BaseEntity>(
  entity: RepositoryEntity<Entity>,
): (target: EntityRepositoryConstructor<Entity>) => void {
  if (
    typeof entity !== "function" ||
    (entity !== BaseEntity && !(entity.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      "Repository requires an entity class extending BaseEntity.",
    );
  }

  return (target) => {
    Object.defineProperty(target, REPOSITORY_ENTITY_METADATA, {
      value: entity,
      configurable: false,
      enumerable: false,
      writable: false,
    });
  };
}
