import type { EntityMetadata, FilterQuery } from "@mikro-orm/core";
import { normalizeWhere } from "@nest-boot/database";

import type {
  ConnectionMetadata,
  CountArgsInterface,
} from "../interfaces/index.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

/**
 * Combines the application scope, client filters, and optional page boundary.
 * @template Entity - The entity type.
 * @param metadata - Connection field and filter definitions.
 * @param entityMetadata - Mapped fields of the target entity.
 * @param args - Search and filter input arguments.
 * @param where - Server-supplied scope and permission constraints.
 * @param searches - Searches already parsed for this connection and dispatch.
 * @param cursorWhere - Page boundary when querying a list.
 * @returns The combined condition, or an empty condition when it is unrestricted.
 */
export function getConnectionWhere<Entity extends object>(
  metadata: ConnectionMetadata<Entity>,
  entityMetadata: EntityMetadata<Entity>,
  args: CountArgsInterface<Entity>,
  where?: FilterQuery<Entity>,
  searches?: Map<string, FilterQuery<Entity> | null>,
  cursorWhere?: FilterQuery<Entity> | null,
): FilterQuery<Entity> {
  let search: FilterQuery<Entity> | null | undefined;
  if (args.query) {
    search = searches?.get(args.query);
    if (search === undefined) {
      search = parseConnectionQuery(args.query, metadata);
      searches?.set(args.query, search);
    }
  }
  const filters = [cursorWhere, where, search, args.filter].filter(
    (filter) => filter != null,
  );

  if (!filters.length) {
    return {};
  }
  const combined =
    filters.length > 1
      ? ({ $and: filters } as FilterQuery<Entity>)
      : filters[0];
  return normalizeWhere(combined, entityMetadata);
}
