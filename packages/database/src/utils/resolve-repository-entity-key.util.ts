import { type EntityName, EntitySchema } from "@mikro-orm/core";

import type { RepositoryEntity } from "../types/repository-entity.type.js";

/**
 * Returns the canonical entity lookup key shared across metadata maps for a repository entity.
 * @param entity - Decorated entity class or `EntitySchema`.
 * @returns Canonical lookup key (`EntitySchema.meta.class` when available, otherwise `entity`).
 */
export function resolveRepositoryEntityKey(
  entity: RepositoryEntity,
): EntityName {
  return EntitySchema.is(entity) && entity.meta.class
    ? (entity.meta.class as EntityName)
    : entity;
}
