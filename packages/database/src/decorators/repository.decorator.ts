import { EntityManager } from "@mikro-orm/core";

import { REPOSITORY_ENTITY_METADATA } from "../database.constants.js";
import { BaseEntity } from "../entities/base.entity.js";
import type { EntityRepositoryConstructor } from "../types/entity-repository-constructor.type.js";
import type { RepositoryEntity } from "../types/repository-entity.type.js";

/**
 * Registers the repository class as a Nest factory provider backed by MikroORM.
 * @template Entity - `BaseEntity` subclass managed by the decorated repository.
 * @param entity - `BaseEntity` subclass managed by this repository.
 * @returns Class decorator binding the repository to the entity.
 * @throws {TypeError} When the entity is invalid or a static provider key is already in use.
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
        // eslint-disable-next-line nest-boot/database-no-repository-lookup -- Share MikroORM's cached repository with Nest.
        value: (em: EntityManager) => em.getRepository(entity),
      },
    });
  };
}
