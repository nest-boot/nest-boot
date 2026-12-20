import {
  type EntityCtor,
  type EntityMetadata,
  EntitySchema,
} from "@mikro-orm/core";
import { omit } from "lodash-es";

import { BaseEntity } from "../entities/base.entity.js";
import type { DatabaseModuleFeatureOptions } from "../interfaces/database-module-feature-options.interface.js";
import type { EntityPrimaryKey } from "../interfaces/entity-primary-key.interface.js";
import { bindPrimaryKeySql } from "./bind-primary-key-sql.util.js";
import { entityPrimaryKey } from "./entity-primary-key.util.js";

/**
 * Collects all keys before discovery so cross-feature references resolve in any order.
 * @param features - Registrations for one database connection.
 * @returns A metadata hook when at least one class uses a configured key.
 * @throws {TypeError} A strategy targets an unsupported entity or conflicts with another registration.
 */
export function primaryKeyDiscovery(
  features: readonly DatabaseModuleFeatureOptions[],
) {
  const keys = new Map<EntityCtor<object>, EntityPrimaryKey>();
  for (const { entities, primaryKey } of features) {
    if (!primaryKey) {
      continue;
    }
    for (const entity of entities ?? []) {
      const target = EntitySchema.is(entity)
        ? (entity.class as EntityCtor<object>)
        : entity;
      if (
        typeof target !== "function" ||
        !(target.prototype instanceof BaseEntity)
      ) {
        throw new TypeError(
          "primaryKey requires explicit BaseEntity classes or their schemas",
        );
      }
      const existing = keys.get(target);
      if (
        existing &&
        (existing.type !== primaryKey.type ||
          existing.generate !== primaryKey.generate)
      ) {
        throw new TypeError(
          `Conflicting primaryKey registrations for ${String(target.name)}`,
        );
      }
      keys.set(target, { ...primaryKey });
    }
  }
  if (!keys.size) {
    return;
  }
  return (meta: EntityMetadata) => {
    const key = keys.get(meta.class);
    if (key) {
      // Discovery runs before inheritance. Only an explicitly mapped ID is present here.
      const mapping = omit(meta.properties.id, [
        "columnTypes",
        "customType",
        "customTypes",
        "length",
        "precision",
        "scale",
        "unsigned",
        "generated",
        "default",
        "defaultRaw",
      ]);
      meta.addProperty({ ...mapping, ...entityPrimaryKey(key) });
    }
    bindPrimaryKeySql(meta, (target) => keys.get(target)?.type);
  };
}
