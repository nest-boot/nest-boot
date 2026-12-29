import type { ObjectQuery } from "@mikro-orm/core";
import { ArgsType, Field, Int } from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";
import { humanize, pluralize, underscore } from "inflection";

import { MAX_CONNECTION_PAGE_SIZE } from "../graphql-connection.constants.js";
import type {
  ConnectionArgsInterface,
  ConnectionFieldOptions,
  OrderInterface,
} from "../interfaces/index.js";
import { createCountArgs } from "./create-filter-args.util.js";
import { getSortableFields } from "./get-sortable-fields.util.js";

/**
 * Creates a GraphQL Args type for connection queries.
 *
 * The generated Args type includes:
 * - `first`/`last`: Number of items to return (for forward/backward pagination)
 * - `after`/`before`: Cursor for pagination position
 * - `query`: Search query string
 * - `filter`: MongoDB-style filter query
 * - `orderBy`: Sorting options
 *
 * Used by ConnectionBuilder.build()
 * @template Entity - The entity type being queried
 * @param entityName - The name to use for the GraphQL type
 * @param fieldOptionsMap - Map of field configurations
 * @param OrderClass - The Order input type class
 * @param FilterScalar - The Filter scalar type
 * @param CountArgs - Shared search and filter arguments
 * @returns A class implementing ConnectionArgsInterface
 * @internal
 */
export function createConnectionArgs<Entity extends object>(
  entityName: string,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  OrderClass: Type<OrderInterface<Entity>>,
  FilterScalar: GraphQLScalarType<ObjectQuery<Entity>>,
  CountArgs = createCountArgs(entityName, fieldOptionsMap, FilterScalar),
): Type<ConnectionArgsInterface<Entity>> {
  const humanizeAndPluralizeEntityName = pluralize(
    humanize(underscore(entityName), true),
  );

  @ArgsType(`${entityName}ConnectionArgs`)
  class ConnectionArgs
    extends CountArgs
    implements ConnectionArgsInterface<Entity>
  {
    @Field(() => Int, {
      nullable: true,
      description: `Returns up to the first \`n\` elements from the list. Use a value from 1 to ${String(MAX_CONNECTION_PAGE_SIZE)}.`,
    })
    first?: number | null;

    @Field(() => Int, {
      nullable: true,
      description: `Returns up to the last \`n\` elements from the list. Use a value from 1 to ${String(MAX_CONNECTION_PAGE_SIZE)}.`,
    })
    last?: number | null;

    @Field(() => String, {
      description: `Returns the elements that come after the specified cursor.`,
      nullable: true,
    })
    after?: string | null;

    @Field(() => String, {
      description: `Returns the elements that come before the specified cursor.`,
      nullable: true,
    })
    before?: string | null;
  }

  if (getSortableFields(fieldOptionsMap).size) {
    Field(() => OrderClass, {
      nullable: true,
      description: `Ordering options for the returned ${humanizeAndPluralizeEntityName}.`,
    })(ConnectionArgs.prototype, "orderBy");
  }

  return ConnectionArgs;
}
