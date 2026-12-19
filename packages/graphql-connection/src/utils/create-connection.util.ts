import type { EntityClass, FilterQuery } from "@mikro-orm/core";
import { Field, ObjectType } from "@nest-boot/graphql";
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
import { createConnectionComplexity } from "./create-connection-complexity.util.js";
import { resolveConnectionPagination } from "./resolve-connection-pagination.util.js";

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

  @Reflect.metadata(GRAPHQL_CONNECTION_METADATA, {
    entityClass,
    fieldOptionsMap,
    filterQuerySchema,
  } satisfies ConnectionMetadata<Entity>)
  @ObjectType(`${entityName}Connection`, {
    isAbstract: true,
    complexity: createConnectionComplexity({
      fieldOptionsMap,
      filterQuerySchema,
    }),
    description: `An auto-generated type for paginating through multiple ${pluralizeEntityName}.`,
  })
  class Connection implements ConnectionInterface<Entity> {
    @Field(() => [EdgeClass], {
      complexity: {
        estimate: ({ parentArgs, childComplexity }) => {
          const pagination = resolveConnectionPagination(parentArgs);
          return "error" in pagination ? 0 : pagination.limit * childComplexity;
        },
        actual: ({ childComplexity }) => childComplexity,
      },
      description: `A list of edges.`,
    })
    edges!: EdgeInterface<Entity>[];

    @Field(() => PageInfo, {
      complexity: 0,
      description: `Information to aid in pagination.`,
    })
    pageInfo!: PageInfo;
  }

  return Connection;
}
