import type {
  AutoPath,
  FilterQuery,
  FindOptions,
  PopulatePath,
} from "@mikro-orm/core";

/**
 * Options for generated connection pages.
 *
 * Connections control pagination and always populate relations independently
 * of the page filter.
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
  "limit" | "offset" | "orderBy" | "populateWhere" | "populate"
> {
  /** Explicit relation paths or all relations. */
  populate?:
    | readonly Exclude<AutoPath<Entity, Hint, `${PopulatePath}`>, "$infer">[]
    | false;

  /**
   * Additional filter query to apply to the connection query.
   * This is merged with any filters from the connection arguments.
   */
  where?: FilterQuery<Entity>;
}
