import type { ObjectQuery } from "@mikro-orm/core";

/**
 * Intersects a parent constraint with application filters.
 * @template Entity - Connection node.
 * @param field - Child relation.
 * @param id - Parent ID.
 * @param where - Additional constraints.
 * @returns The combined scope.
 */
export function parentWhere<Entity extends object>(
  field: string,
  id: string,
  where?: ObjectQuery<Entity>,
): ObjectQuery<Entity> {
  const condition = { [field]: id };
  return (
    where == null ? condition : { $and: [where, condition] }
  ) as ObjectQuery<Entity>;
}
