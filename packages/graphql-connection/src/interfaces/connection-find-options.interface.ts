import type { FilterQuery, FindOptions } from "@mikro-orm/core";

/**
 * Options for the ConnectionManager.find method.
 *
 * Extends MikroORM FindOptions but excludes pagination-related options
 * (limit, offset, orderBy) which are handled by the connection arguments.
 * @template Entity - The entity type being queried
 * @template Hint - Type hints for population
 * @template Fields - Fields to select
 * @template Excludes - Fields to exclude
 */
export interface ConnectionFindOptions<
  Entity extends object,
  Hint extends string = never,
  Fields extends string = "*",
  Excludes extends string = never,
> extends Omit<
  FindOptions<Entity, Hint, Fields, Excludes>,
  "limit" | "offset" | "orderBy"
> {
  /**
   * Additional filter query to apply to the connection query.
   * This is merged with any filters from the connection arguments.
   */
  where?: FilterQuery<Entity>;
}
