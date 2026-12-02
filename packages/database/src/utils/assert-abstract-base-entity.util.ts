import {
  type EntityMetadata,
  EntitySchema,
  MetadataStorage,
} from "@mikro-orm/core";

import { BaseEntity } from "../entities/base.entity.js";

/**
 * Validates that `base` extends `BaseEntity` and has no concrete (non-abstract)
 * MikroORM entity class in its prototype chain.
 * @param base - Candidate base class passed to an entity mixin.
 * @param mixinName - Name of the calling mixin for error reporting.
 */
export function assertAbstractBaseEntity(
  base: unknown,
  mixinName: string,
): void {
  if (
    typeof base !== "function" ||
    (base !== BaseEntity && !(base.prototype instanceof BaseEntity))
  ) {
    throw new TypeError(
      `${mixinName} requires a base class extending BaseEntity`,
    );
  }

  let current: unknown = base;
  while (
    typeof current === "function" &&
    current !== BaseEntity &&
    current !== Function.prototype &&
    current !== Object.prototype
  ) {
    const schemaMeta = EntitySchema.REGISTRY.get(current)?.meta;
    const decoratorMeta = Object.hasOwn(current, MetadataStorage.META_SYMBOL)
      ? (current as unknown as Record<symbol, EntityMetadata | undefined>)[
          MetadataStorage.META_SYMBOL
        ]
      : undefined;

    for (const meta of [schemaMeta, decoratorMeta]) {
      if (meta && !meta.abstract) {
        throw new TypeError(
          `${mixinName} cannot extend concrete entity ${current.name || "(anonymous)"}; extend BaseEntity or an abstract base class instead`,
        );
      }
    }

    current = Object.getPrototypeOf(current);
  }
}
