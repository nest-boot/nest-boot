import type { EntityClass, FilterQuery } from "@mikro-orm/core";
import {
  Extensions,
  Field,
  fieldCostDefaults,
  ObjectType,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { pluralize } from "inflection";
import type { ZodType } from "zod";

import { GRAPHQL_CONNECTION_METADATA } from "../graphql-connection.constants.js";
import {
  ConnectionFieldOptions,
  ConnectionInterface,
  ConnectionMetadata,
  EdgeInterface,
} from "../interfaces/index.js";
import { PageInfo } from "../objects/index.js";
import { estimateConnectionFilterCost } from "./estimate-connection-filter-cost.util.js";

/**
 * Creates a GraphQL Connection type for cursor-based pagination.
 *
 * The generated Connection type includes:
 * - `edges`: List of edges containing nodes and cursors
 * - `pageInfo`: Pagination information (hasNextPage, hasPreviousPage, cursors)
 *
 * Used by ConnectionBuilder.build()
 * @template Entity - The entity type for the connection
 * @param entityClass - The MikroORM entity class
 * @param entityName - The name to use for the GraphQL type
 * @param EdgeClass - The Edge type class to use for edges
 * @param fieldOptionsMap - Map of field configurations
 * @param filterQuerySchema - Zod schema for validating filter queries
 * @returns A class implementing ConnectionInterface
 * @internal
 */
export function createConnection<Entity extends object>(
  entityClass: EntityClass<Entity>,
  entityName: string,
  EdgeClass: Type<EdgeInterface<Entity>>,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  filterQuerySchema: ZodType<FilterQuery<Entity>>,
): Type<ConnectionInterface<Entity>> {
  const pluralizeEntityName = pluralize(entityName);

  const metadata = {
    entityClass,
    fieldOptionsMap,
    filterQuerySchema,
  } satisfies ConnectionMetadata<Entity>;

  @Reflect.metadata(GRAPHQL_CONNECTION_METADATA, metadata)
  @Extensions(
    fieldCostDefaults(() => ({
      cost: (args) => 2 + estimateConnectionFilterCost(args, metadata),
      listSize: {
        slicingArguments: ["first", "last"],
        sizedFields: ["edges"],
        // Preserve the connection resolver's field-level pagination errors.
        requireOneSlicingArgument: false,
      },
    })),
  )
  @ObjectType(`${entityName}Connection`, {
    isAbstract: true,
    description: `An auto-generated type for paginating through multiple ${pluralizeEntityName}.`,
  })
  class Connection implements ConnectionInterface<Entity> {
    @Field(() => [EdgeClass], {
      cost: 0,
      description: `A list of edges.`,
    })
    edges!: EdgeInterface<Entity>[];

    @Field(() => PageInfo, {
      cost: 0,
      description: `Information to aid in pagination.`,
    })
    pageInfo!: PageInfo;
  }

  return Connection;
}
