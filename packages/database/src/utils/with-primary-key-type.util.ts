import type { EntityCtor } from "@mikro-orm/core";

import type { PrimaryKeyType } from "../types/primary-key-type.type.js";
import type { PrimaryKeyTypeResolver } from "../types/primary-key-type-resolver.type.js";

// Only callbacks created by withPrimaryKeyType use these factories.
export const rendererFactories = new WeakMap<
  object,
  (resolvePrimaryKeyType: PrimaryKeyTypeResolver) => unknown
>();

/**
 * Renders a policy or trigger using the storage type of a referenced entity's ID.
 * @param entity - Deferred reference to the entity supplying the ID.
 * @param render - Builds SQL from mapped columns and the resolved SQL type.
 * @returns A callback for MikroORM policy or trigger metadata.
 */
export function withPrimaryKeyType(
  entity: () => EntityCtor<object>,
  render: (columns: Record<string, string>, type: PrimaryKeyType) => string,
): (columns: Record<string, string>) => string {
  const callback = (columns: Record<string, string>) => render(columns, "uuid");
  // MikroORM resolves inherited ID mappings after onMetadata and before rendering SQL.
  rendererFactories.set(
    callback,
    (resolvePrimaryKeyType) => (columns: Record<string, string>) =>
      render(columns, resolvePrimaryKeyType(entity())),
  );
  return callback;
}
