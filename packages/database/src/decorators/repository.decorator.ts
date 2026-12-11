import { EntityManager } from "@mikro-orm/core";

import {
  AUTO_LOAD_REPOSITORY_ENTITY,
  REPOSITORY_ENTITY_METADATA,
} from "../database.constants.js";
import { BaseEntity } from "../entities/base.entity.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";
import { getManagedRepository } from "../utils/get-managed-repository.util.js";

/**
 * Registers the repository class as a Nest factory provider backed by MikroORM.
 * @template Entity - `BaseEntity` subclass managed by the decorated repository.
 * @param entity - `BaseEntity` subclass managed by this repository.
 * @param options - Set autoLoadEntity to false for tables contributed by an optional feature. Nest receives null when the entity is absent.
 * @param options.autoLoadEntity - Include the entity in ORM discovery by default.
 * @returns Class decorator binding the repository to the entity.
 * @throws {TypeError} When the entity is invalid or a static provider key is already in use.
 */
export function Repository<Entity extends BaseEntity>(
  entity: RepositoryEntity<Entity>,
  options: { autoLoadEntity?: boolean } = {},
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
    for (const key of [
      "provide",
      "inject",
      "useFactory",
      "useClass",
      "useValue",
      "useExisting",
    ]) {
      if (Object.hasOwn(target, key)) {
        throw new TypeError(
          `Repository "${target.name}" reserves static property "${key}".`,
        );
      }
    }

    // Nest 12 recognizes factory providers by their properties, including on class tokens.
    Object.defineProperties(target, {
      [AUTO_LOAD_REPOSITORY_ENTITY]: {
        value: options.autoLoadEntity !== false,
      },
      [REPOSITORY_ENTITY_METADATA]: { value: entity },
      provide: {
        get() {
          if (this !== target) {
            throw new TypeError(
              "Decorate each repository subclass with @Repository(Entity).",
            );
          }
          return target;
        },
      },
      inject: { value: [EntityManager] },
      useFactory: {
        value: (em: EntityManager) => {
          if (
            options.autoLoadEntity === false &&
            !em.getMetadata().has(entity)
          ) {
            return null;
          }
          return getManagedRepository(em, entity);
        },
      },
    });
  };
}
