import { type EntityKey, ReferenceKind } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { type BaseEntity, normalizeUuid } from "@nest-boot/database";

import type { ConnectionClass } from "../types/connection-class.type.js";
import { getConnectionMetadata } from "./get-connection-metadata.util.js";

/**
 * Resolves the node-side field, including MikroORM's inverse for a native collection.
 * @template Entity - Connection node.
 * @param em - Current manager.
 * @param connection - Node connection.
 * @param scope - Parent and requested relation, if any.
 * @param scope.parent - Entity owning the requested page.
 * @param scope.field - Node relation or parent collection.
 * @returns The parent key, node field and batching eligibility.
 * @throws {Error} For an invalid relation or missing parent ID.
 */
export function resolveParentScope<Entity extends BaseEntity>(
  em: SqlEntityManager,
  connection: ConnectionClass<Entity>,
  scope?: { parent: BaseEntity; field: string },
) {
  if (!scope) {
    return { canBatch: true };
  }
  const { parent, field } = scope;
  const meta = em.getMetadata(getConnectionMetadata(connection).entityClass);
  const owner = em.getMetadata().find(parent.constructor);
  const collection = owner?.properties[field];
  const isCollection =
    collection?.targetMeta?.class === meta.class &&
    (collection.kind === ReferenceKind.ONE_TO_MANY ||
      collection.kind === ReferenceKind.MANY_TO_MANY);
  const key = (
    isCollection ? collection.mappedBy || collection.inversedBy : field
  ) as EntityKey<Entity>;
  const prop = meta.properties[key];
  const direct =
    prop?.kind === ReferenceKind.MANY_TO_ONE &&
    prop.fieldNames.length === 1 &&
    !prop.targetKey;
  const pivot =
    isCollection &&
    prop?.kind === ReferenceKind.MANY_TO_MANY &&
    prop.joinColumns?.length === 1 &&
    prop.inverseJoinColumns?.length === 1;
  if (
    !parent.id ||
    !(direct || pivot) ||
    !prop.targetMeta ||
    !(parent instanceof prop.targetMeta.class)
  ) {
    throw new Error(
      `Expected an entity with an ID and a many-to-one relation or matching parent collection for ${meta.className} (${field}).`,
    );
  }
  const primary = prop.targetMeta.getPrimaryProps()[0];
  const column = primary.columnTypes[0];
  const id = String(parent.id);
  const uuid = normalizeUuid(id, primary);
  return {
    id: uuid ?? id,
    field: key,
    canBatch:
      !meta.virtual &&
      meta.getPrimaryProps()[0].fieldNames[0] === "id" &&
      // Unusual UUID spellings need PostgreSQL to resolve the parent key.
      (uuid !== undefined || column === "bigint" || column === "int8"),
  };
}
