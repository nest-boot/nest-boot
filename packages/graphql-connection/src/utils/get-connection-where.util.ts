import type { FilterQuery } from "@mikro-orm/core";

import type {
  ConnectionMetadata,
  CountArgsInterface,
} from "../interfaces/index.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

/**
 * Combines the application scope, client filters, and optional page boundary.
 * @template Entity - The entity type.
 * @param metadata - Connection field and filter definitions.
 * @param args - Search and filter input arguments.
 * @param where - Server-supplied scope and permission constraints.
 * @param cursorWhere - Page boundary when querying a list.
 * @returns The combined condition, or an empty condition when it is unrestricted.
 */
export function getConnectionWhere<Entity extends object>(
  metadata: ConnectionMetadata<Entity>,
  args: CountArgsInterface<Entity>,
  where?: FilterQuery<Entity>,
  cursorWhere?: FilterQuery<Entity> | null,
): FilterQuery<Entity> {
  const filters = [
    cursorWhere,
    where,
    parseConnectionQuery(args.query, metadata),
    args.filter,
  ].filter((filter) => filter != null);

  if (filters.length === 0) {
    return {};
  }
  return filters.length === 1
    ? filters[0]
    : ({ $and: filters } as FilterQuery<Entity>);
}
