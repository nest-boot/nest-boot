import type { ObjectQuery } from "@mikro-orm/core";
import { ArgsType, Extensions, Field } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";
import { humanize, pluralize, underscore } from "inflection";

import { CONNECTION_DEFINITION_EXTENSION } from "../graphql-connection.constants.js";
import type {
  ConnectionFieldOptions,
  CountArgsInterface,
} from "../interfaces/index.js";
import type { ConnectionClass } from "../types/connection-class.type.js";

/**
 * Creates the GraphQL arguments shared by list and count queries.
 * @template Entity - The entity type.
 * @param entityName - Entity name used for the GraphQL type.
 * @param fieldOptionsMap - Field configurations.
 * @param FilterScalar - Filter scalar shared by the two operations.
 * @param connection - Connection definition shared by the list and count.
 * @returns The count arguments class.
 */
export function createCountArgs<Entity extends object>(
  entityName: string,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  FilterScalar: GraphQLScalarType<ObjectQuery<Entity>>,
  connection?: ConnectionClass<Entity>,
): Type<CountArgsInterface<Entity>> {
  const humanizeAndPluralizeEntityName = pluralize(
    humanize(underscore(entityName), true),
  );

  const filterableFields = [...fieldOptionsMap.values()].filter(
    (field) => field.filterable !== false,
  );

  @ArgsType(`${entityName}CountArgs`)
  class CountArgs implements CountArgsInterface<Entity> {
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

    @Extensions(
      connection ? { [CONNECTION_DEFINITION_EXTENSION]: () => connection } : {},
    )
    @Field(() => FilterScalar, {
      nullable: true,
      description: `Filter ${humanizeAndPluralizeEntityName} using MongoDB query syntax.`,
    })
    filter?: ObjectQuery<Entity> | null;
  }

  return CountArgs;
}
