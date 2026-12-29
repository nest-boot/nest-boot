import type { ObjectQuery } from "@mikro-orm/core";
import { ArgsType, Extensions, Field } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";
import { humanize, pluralize, underscore } from "inflection";

import {
  BULK_ARGS_EXTENSION,
  CONNECTION_DEFINITION_EXTENSION,
} from "../graphql-connection.constants.js";
import type {
  ConnectionFieldOptions,
  FilterArgsInterface,
} from "../interfaces/index.js";
import type { ConnectionClass } from "../types/connection-class.type.js";

/**
 * Builds the shared selection fields for counts and bulk mutations.
 * @param kind - The public argument type to generate.
 * @returns A factory for the requested argument type.
 */
export function createFilterArgs(kind: "Count" | "Bulk") {
  /**
   * Creates the GraphQL search and filter arguments.
   * @template Entity - The entity type.
   * @param entityName - Entity name used for the GraphQL type.
   * @param fieldOptionsMap - Field configurations.
   * @param FilterScalar - Filter scalar shared by lists, counts and bulk mutations.
   * @param connection - Connection definition that owns these arguments.
   * @returns The generated argument class.
   */
  return function createArgs<Entity extends object>(
    entityName: string,
    fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
    FilterScalar: GraphQLScalarType<ObjectQuery<Entity>>,
    connection?: ConnectionClass<Entity>,
  ): Type<FilterArgsInterface<Entity>> {
    const humanizeAndPluralizeEntityName = pluralize(
      humanize(underscore(entityName), true),
    );

    const filterableFields = [...fieldOptionsMap.values()].filter(
      (field) => field.filterable !== false,
    );

    @ArgsType(`${entityName}${kind}Args`)
    class FilterArgs implements FilterArgsInterface<Entity> {
      @Field(() => String, {
        nullable: true,
        description:
          filterableFields.length > 0
            ? `Apply one or multiple filters to the query.\nSupported filter parameters:\n${filterableFields
                .map(({ field }) => `\`${field}\``)
                .join(", ")}`
            : `Optional search query string for ${humanizeAndPluralizeEntityName} (no search filter parameters are configured on this connection).`,
      })
      query?: string | null;

      @Extensions({
        ...(connection && {
          [CONNECTION_DEFINITION_EXTENSION]: () => connection,
        }),
        ...(kind === "Bulk" && { [BULK_ARGS_EXTENSION]: true }),
      })
      @Field(() => FilterScalar, {
        nullable: true,
        description: `Filter ${humanizeAndPluralizeEntityName} using MongoDB query syntax.`,
      })
      filter?: ObjectQuery<Entity> | null;
    }

    return FilterArgs;
  };
}

/** Creates search and filter arguments for counts and the base of paginated lists. */
export const createCountArgs = createFilterArgs("Count");

/** Creates selection arguments for bulk mutations without pagination or ordering. */
export const createBulkArgs = createFilterArgs("Bulk");
