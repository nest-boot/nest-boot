import type { EntityMetadata, FilterQuery, ObjectQuery } from "@mikro-orm/core";
import { normalizeWhere } from "@nest-boot/database";

import type {
  ConnectionMetadata,
  CountArgsInterface,
} from "../interfaces/index.js";
import { isObject } from "./is-object.util.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

/**
 * Combines the application scope, client filters, and optional page boundary.
 * @template Entity - The entity type.
 * @param metadata - Connection field and filter definitions.
 * @param entityMetadata - Mapped fields of the target entity.
 * @param args - Search and filter input arguments.
 * @param where - Server-supplied scope and permission constraints.
 * @param searches - Searches already parsed for this connection and dispatch.
 * @param collectionWhere - Declarative filter on the parent collection.
 * @param cursorWhere - Page boundary when querying a list.
 * @returns The combined condition, or an empty condition when it is unrestricted.
 * @throws {TypeError} If a top-level condition is a scalar or array.
 */
export function getConnectionWhere<Entity extends object>(
  metadata: ConnectionMetadata<Entity>,
  entityMetadata: EntityMetadata<Entity>,
  args: CountArgsInterface<Entity>,
  where?: ObjectQuery<Entity>,
  searches?: Map<string, ObjectQuery<Entity> | null>,
  collectionWhere?: FilterQuery<Entity>,
  cursorWhere?: ObjectQuery<Entity> | null,
): ObjectQuery<Entity> {
  if (where !== undefined && !isObject(where)) {
    throw new TypeError(
      "Connection where must be an object. Use { id } or { id: { $in: ids } }.",
    );
  }
  if (args.filter != null && !isObject(args.filter)) {
    throw new TypeError("Connection filter must be an object.");
  }
  let search: ObjectQuery<Entity> | null | undefined;
  if (args.query) {
    search = searches?.get(args.query);
    if (search === undefined) {
      search = parseConnectionQuery(args.query, metadata);
      searches?.set(args.query, search);
    }
  }
  const filters = [
    cursorWhere,
    collectionWhere,
    where,
    search,
    args.filter,
  ].filter((filter) => filter != null);

  if (!filters.length) {
    return {};
  }
  const combined =
    filters.length === 1 && isObject(filters[0])
      ? filters[0]
      : ({ $and: filters } as ObjectQuery<Entity>);
  return normalizeWhere(combined, entityMetadata) as ObjectQuery<Entity>;
}
