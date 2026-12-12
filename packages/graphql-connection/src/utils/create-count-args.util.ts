import type { FilterQuery } from "@mikro-orm/core";
import { ArgsType, Extensions, Field } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";
import { humanize, pluralize, underscore } from "inflection";

import { CONNECTION_DEFINITION_EXTENSION } from "../graphql-connection.constants.js";
import type {
  ConnectionFieldOptions,
  ConnectionMetadata,
  CountArgsInterface,
} from "../interfaces/index.js";

/**
 * Creates the GraphQL arguments shared by list and count queries.
 * @template Entity - The entity type.
 * @param entityName - Entity name used for the GraphQL type.
 * @param fieldOptionsMap - Field configurations.
 * @param FilterScalar - Filter scalar shared by the two operations.
 * @returns The count arguments class.
 */
export function createCountArgs<Entity extends object>(
  entityName: string,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  FilterScalar: GraphQLScalarType<FilterQuery<Entity>>,
): Type<CountArgsInterface<Entity>> {
  const humanizeAndPluralizeEntityName = pluralize(
    humanize(underscore(entityName), true),
  );

  const filterableFields = [...fieldOptionsMap.values()].filter(
    (field) => field.filterable,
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

    @Extensions({
      [CONNECTION_DEFINITION_EXTENSION]: (
        metadata: ConnectionMetadata<Entity>,
      ) =>
        metadata.entityName === entityName &&
        metadata.fieldOptionsMap === fieldOptionsMap,
    })
    @Field(() => FilterScalar, {
      nullable: true,
      description: `Filter ${humanizeAndPluralizeEntityName} using MongoDB query syntax.`,
    })
    filter?: FilterQuery<Entity> | null;
  }

  return CountArgs;
}
