import { FilterQuery } from "@mikro-orm/core";
import { GraphQLScalarType } from "graphql";

import type { FilterQuerySchema } from "../types/filter-query-schema.type.js";

/**
 * The result of creating a filter scalar and schema.
 * @template Entity - The entity type for the filter
 */
export interface CreateFilterResult<Entity extends object> {
  /**
   * The GraphQL scalar type for the filter.
   */
  Filter: GraphQLScalarType<FilterQuery<Entity>>;

  /**
   * The Zod schema for validating filter queries.
   */
  filterQuerySchema: FilterQuerySchema<Entity>;
}
