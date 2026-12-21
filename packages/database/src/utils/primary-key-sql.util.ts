import type { EntityCtor, EntityMetadata } from "@mikro-orm/core";

import type { EntityPrimaryKey } from "../interfaces/entity-primary-key.interface.js";
import type { PrimaryKeyResolver } from "../types/primary-key-resolver.type.js";

type KeyType = EntityPrimaryKey["type"];

// Only bind callbacks explicitly declared with primaryKeySql. Leave application SQL untouched.
export const renderers = new WeakMap<
  object,
  (resolve: PrimaryKeyResolver) => unknown
>();
export const tenantDefaults = new WeakMap<
  object,
  (meta: EntityMetadata, resolve: PrimaryKeyResolver) => void
>();

/**
 * Renders a policy or trigger using the storage type of a referenced entity's ID.
 * @param entity - Deferred reference to the entity supplying the ID.
 * @param render - Builds SQL from mapped columns and the resolved SQL type.
 * @returns A callback for MikroORM policy or trigger metadata.
 */
export function primaryKeySql(
  entity: () => EntityCtor<object>,
  render: (columns: Record<string, string>, type: KeyType) => string,
): (columns: Record<string, string>) => string {
  const callback = (columns: Record<string, string>) => render(columns, "uuid");
  renderers.set(callback, (resolve) => {
    const type = resolve(entity());
    return type
      ? (columns: Record<string, string>) => render(columns, type)
      : callback;
  });
  return callback;
}
