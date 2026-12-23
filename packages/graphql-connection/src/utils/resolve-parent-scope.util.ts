import { type EntityKey, ReferenceKind } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { type BaseEntity, normalizeUuid } from "@nest-boot/database";

import type { ParentScope } from "../interfaces/parent-scope.interface.js";
import type { ConnectionClass } from "../types/connection-class.type.js";
import { getConnectionMetadata } from "./get-connection-metadata.util.js";

/**
 * Resolves the inverse field and constraints of a parent collection.
 * @template Entity - Connection node.
 * @param em - Current manager.
 * @param connection - Node connection.
 * @param scope - Parent and requested relation, if any.
 * @returns Parent key, inverse field, collection filter and batching eligibility.
 * @throws {Error} For an invalid collection or missing parent ID.
 */
export function resolveParentScope<Entity extends BaseEntity>(
  em: SqlEntityManager,
  connection: ConnectionClass<Entity>,
  scope?: ParentScope,
) {
  if (!scope) {
    return { canBatch: true };
  }
  const { parent } = scope;
  const meta = em.getMetadata(getConnectionMetadata(connection).entityClass);
  const owner = em.getMetadata().find(parent.constructor);
  const collection = owner?.properties[scope.collection];
  const key = (collection?.mappedBy ??
    collection?.inversedBy) as EntityKey<Entity>;
  const prop = meta.properties[key];
  const direct =
    collection?.kind === ReferenceKind.ONE_TO_MANY &&
    prop?.kind === ReferenceKind.MANY_TO_ONE &&
    prop.fieldNames.length === 1 &&
    !prop.targetKey;
  const pivot =
    collection?.kind === ReferenceKind.MANY_TO_MANY &&
    prop?.kind === ReferenceKind.MANY_TO_MANY &&
    prop.joinColumns?.length === 1 &&
    prop.inverseJoinColumns?.length === 1;
  if (
    !parent.id ||
    collection?.targetMeta?.class !== meta.class ||
    !(direct || pivot) ||
    !prop.targetMeta ||
    !(parent instanceof prop.targetMeta.class)
  ) {
    throw new Error(
      `Expected an entity with an ID and a one-to-many or many-to-many collection for ${meta.className} (${scope.collection}).`,
    );
  }
  const primary = prop.targetMeta.getPrimaryProps()[0];
  const column = primary.columnTypes[0];
  const id = String(parent.id);
  const uuid = normalizeUuid(id, primary);
  // Group keys must match PostgreSQL's spelling of each returned ID.
  const canonicalBigInt =
    (column === "bigint" || column === "int8") && /^(?:0|-?[1-9]\d*)$/.test(id);
  return {
    id: uuid ?? id,
    field: key,
    collectionWhere: collection.where,
    canBatch:
      !meta.virtual &&
      meta.getPrimaryProps()[0].fieldNames[0] === "id" &&
      (uuid !== undefined || canonicalBigInt),
  };
}
