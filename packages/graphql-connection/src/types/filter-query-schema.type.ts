import { FilterQuerySchemaBuilder } from "mikro-orm-filter-query-schema";

/**
 * The Zod schema type returned by FilterQuerySchemaBuilder.
 * @template Entity - The entity type for the filter
 */
export type FilterQuerySchema<Entity extends object> = ReturnType<
  FilterQuerySchemaBuilder<Entity>["build"]
>;
