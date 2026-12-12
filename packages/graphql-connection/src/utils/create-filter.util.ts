import { FilterQuery } from "@mikro-orm/core";
import { tokenizer } from "@nest-boot/database";
import { GraphQLScalarType } from "graphql";
import {
  FieldOptions as FilterFieldOptions,
  FieldType,
  FilterOptions,
  FilterQuerySchemaBuilder,
} from "mikro-orm-filter-query-schema";

import {
  CONNECTION_FILTER_INPUTS,
  COUNT_COMPLEXITY_EXTENSION,
} from "../graphql-connection.constants.js";
import type { CreateFilterResult } from "../interfaces/create-filter-result.interface.js";
import { ConnectionFieldOptions } from "../interfaces/index.js";
import type { FilterQuerySchema } from "../types/filter-query-schema.type.js";
import { createCountComplexity } from "./create-count-complexity.util.js";
import { getTimezoneOffset } from "./get-timezone-offset.util.js";
import { normalizeDateFilter } from "./normalize-date-filter.util.js";
import { parseJson } from "./parse-json.util.js";
import { parseLiteralValue } from "./parse-literal-value.util.js";

/**
 * Creates a GraphQL Filter scalar type and validation schema.
 *
 * The Filter scalar accepts MongoDB-style query syntax and validates
 * it against the configured field options.
 *
 * Used by ConnectionBuilder.build()
 * @template Entity - The entity type being filtered
 * @param entityName - The name to use for the GraphQL scalar
 * @param fieldOptionsMap - Map of field configurations
 * @param filterOptions - Options for filter complexity limits
 * @returns An object containing the Filter scalar and filterQuerySchema
 * @internal
 */
export function createFilter<Entity extends object>(
  entityName: string,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  filterOptions?: FilterOptions,
): CreateFilterResult<Entity> {
  const filterableFields = [...fieldOptionsMap.values()]
    .filter((field) => field.filterable !== false)
    .map((field) => field.field);

  const builder = new FilterQuerySchemaBuilder<Entity>({
    ...filterOptions,
    operatorTransforms: {
      $fulltext: (value) => tokenizer(value).join(" "),
      ...filterOptions?.operatorTransforms,
    },
  });

  for (const [, options] of fieldOptionsMap) {
    if (options.filterable !== false) {
      builder.addField(
        options as unknown as FilterFieldOptions<Entity, FieldType, string>,
      );
    }
  }

  const dateFields = new Set(
    [...fieldOptionsMap.values()]
      .filter(
        (options) =>
          options.filterable !== false &&
          options.type === "date" &&
          !options.calendarDate &&
          !options.array &&
          typeof options.replacement !== "function",
      )
      .map((options) =>
        typeof options.replacement === "string"
          ? options.replacement
          : options.field,
      ),
  );
  // Date-only values on registered date paths represent whole days, including
  // callback output targeting those paths. Use timestamps for exact instants.
  const filterQuerySchema: FilterQuerySchema<Entity> = builder
    .build()
    .transform(
      (filter) =>
        normalizeDateFilter(
          filter,
          dateFields,
          getTimezoneOffset(),
        ) as FilterQuery<Entity>,
    );

  const countComplexity = createCountComplexity({
    fieldOptionsMap,
    filterQuerySchema,
  });
  const description = `A filter for ${entityName} that accepts MongoDB query syntax.`;
  const coerce = (input: unknown) => {
    const filter = filterQuerySchema.parse(input);
    if (filter !== null && typeof filter === "object") {
      CONNECTION_FILTER_INPUTS.set(filter, input);
    }
    return filter;
  };
  const Filter = new GraphQLScalarType<FilterQuery<Entity>>({
    name: `${entityName}Filter`,
    extensions: { [COUNT_COMPLEXITY_EXTENSION]: countComplexity },
    description:
      filterableFields.length > 0
        ? `${description}\nSupported fields: ${filterableFields.join(", ")}`
        : description,
    serialize: (value) => value as FilterQuery<Entity>,
    parseValue: (value) => {
      const parsed = parseJson(value);
      return coerce(parsed);
    },
    parseLiteral: (ast) => {
      const parsed = parseLiteralValue(ast);
      return coerce(parsed);
    },
  });

  return { Filter, filterQuerySchema };
}
