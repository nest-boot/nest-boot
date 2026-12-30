import { ObjectQuery } from "@mikro-orm/core";
import { tokenizer } from "@nest-boot/database";
import { SCALAR_INPUT_CLONE_EXTENSION } from "@nest-boot/graphql";
import { GraphQLScalarType, valueFromASTUntyped } from "graphql";
import {
  FieldOptions as FilterFieldOptions,
  FieldType,
  FilterOptions,
  FilterQuerySchemaBuilder,
} from "mikro-orm-filter-query-schema";

import {
  CONNECTION_FILTER_INPUTS,
  FILTER_METADATA_EXTENSION,
} from "../graphql-connection.constants.js";
import type { CreateFilterResult } from "../interfaces/create-filter-result.interface.js";
import { ConnectionFieldOptions } from "../interfaces/index.js";
import type { FilterQuerySchema } from "../types/filter-query-schema.type.js";
import { getFilterTimezone } from "./get-filter-timezone.util.js";
import { normalizeDateField } from "./normalize-date-field.util.js";
import { normalizeDateFilter } from "./normalize-date-filter.util.js";
import { parseJson } from "./parse-json.util.js";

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
 * @param filterOptions - Structural limits for filter inputs
 * @returns An object containing the Filter scalar and filterQuerySchema
 * @internal
 */
export function createFilter<Entity extends object>(
  entityName: string,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  filterOptions?: FilterOptions,
): CreateFilterResult<Entity> {
  const filterableFields: string[] = [];
  const dateFields = new Map<string, "date" | "datetime">();
  const builder = new FilterQuerySchemaBuilder<Entity>({
    ...filterOptions,
    operatorTransforms: {
      $fulltext: (value) => tokenizer(value).join(" "),
      ...filterOptions?.operatorTransforms,
    },
  });

  for (const options of fieldOptionsMap.values()) {
    if (options.filterable === false) {
      continue;
    }
    filterableFields.push(options.field);
    const { field, type, replacement } = options;
    let definition = options;
    if (type === "date" || type === "datetime") {
      if (typeof replacement === "function") {
        // Resolve temporal operators before the callback chooses its target paths.
        definition = {
          ...options,
          replacement: ({ operator, value }) =>
            normalizeDateField(
              field,
              type,
              { [operator]: value },
              getFilterTimezone,
              (op, operand) =>
                replacement({
                  field,
                  operator: op,
                  value: operand,
                } as Parameters<typeof replacement>[0]),
            ) as ObjectQuery<Entity>,
        };
      } else {
        dateFields.set(replacement ?? field, type);
      }
    }
    builder.addField(
      definition as unknown as FilterFieldOptions<Entity, FieldType, string>,
    );
  }
  // Normalize after validation so aliases and callback output use entity paths.
  const schema = builder.build();
  const filterQuerySchema = (
    dateFields.size
      ? schema.transform((filter) => normalizeDateFilter(filter, dateFields))
      : schema
  ) as FilterQuerySchema<Entity>;

  const description = `A filter for ${entityName} that accepts MongoDB query syntax.`;
  const coerce = (input: unknown) => {
    const filter = filterQuerySchema.parse(input);
    CONNECTION_FILTER_INPUTS.set(filter, input);
    return filter;
  };
  const Filter = new GraphQLScalarType<ObjectQuery<Entity>>({
    name: `${entityName}Filter`,
    extensions: {
      [SCALAR_INPUT_CLONE_EXTENSION]: (source: object, copy: object) => {
        if (CONNECTION_FILTER_INPUTS.has(source)) {
          CONNECTION_FILTER_INPUTS.set(
            copy,
            CONNECTION_FILTER_INPUTS.get(source),
          );
        }
      },
      [FILTER_METADATA_EXTENSION]: { fieldOptionsMap, filterQuerySchema },
    },
    description:
      filterableFields.length > 0
        ? `${description}\nSupported fields: ${filterableFields.join(", ")}`
        : description,
    coerceOutputValue: (value) => value as ObjectQuery<Entity>,
    coerceInputValue: (value) => coerce(parseJson(value)),
    coerceInputLiteral: (ast) => coerce(valueFromASTUntyped(ast)),
  });

  return { Filter, filterQuerySchema };
}
