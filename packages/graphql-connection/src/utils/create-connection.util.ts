import type { Collection, EntityClass, EntityKey } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import {
  Extensions,
  Field,
  fieldCostDefaults,
  ObjectType,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { pluralize } from "inflection";

import { ConnectionBatcher } from "../connection-batcher.js";
import { GRAPHQL_CONNECTION_METADATA } from "../graphql-connection.constants.js";
import type { ConnectionFindOptions } from "../interfaces/connection-find-options.interface.js";
import type {
  ConnectionArgsInterface,
  ConnectionResult,
  CountArgsInterface,
} from "../interfaces/index.js";
import {
  ConnectionFieldOptions,
  ConnectionInterface,
  ConnectionMetadata,
  EdgeInterface,
  OrderFieldValue,
} from "../interfaces/index.js";
import type { Count } from "../objects/count.object.js";
import { PageInfo } from "../objects/index.js";
import type { ConnectionCountOptions } from "../types/connection-count-options.type.js";
import type { FilterQuerySchema } from "../types/filter-query-schema.type.js";
import { estimateConnectionFilterCost } from "./estimate-connection-filter-cost.util.js";

type ParentCollection<Entity, Parent extends BaseEntity> = {
  [K in EntityKey<Parent>]: Parent[K] extends Collection<infer Target>
    ? Target extends Entity
      ? K
      : never
    : never;
}[EntityKey<Parent>];

/**
 * Creates a GraphQL Connection type for cursor-based pagination.
 *
 * The generated Connection type includes:
 * - `edges`: List of edges containing nodes and cursors
 * - `pageInfo`: Pagination information (hasNextPage, hasPreviousPage, cursors)
 *
 * Used by ConnectionBuilder.build()
 * @template Entity - The entity type for the connection
 * @template Field - Sort properties registered by the connection.
 * @param entityClass - The MikroORM entity class
 * @param entityName - The name to use for the GraphQL type
 * @param EdgeClass - The Edge type class to use for edges
 * @param fieldOptionsMap - Map of field configurations
 * @param filterQuerySchema - Zod schema for validating filter queries
 * @returns A class implementing ConnectionInterface
 * @internal
 */
export function createConnection<
  Entity extends BaseEntity,
  Field extends OrderFieldValue<Entity> = OrderFieldValue<Entity>,
>(
  entityClass: EntityClass<Entity>,
  entityName: string,
  EdgeClass: Type<EdgeInterface<Entity>>,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  filterQuerySchema: FilterQuerySchema<Entity>,
) {
  const batcher = new ConnectionBatcher<Entity>();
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
        // Let the resolver enforce exactly one of first and last.
        requireOneSlicingArgument: false,
      },
    })),
  )
  @ObjectType(`${entityName}Connection`, {
    isAbstract: true,
    description: `An auto-generated type for paginating through multiple ${pluralizeEntityName}.`,
  })
  class Connection implements ConnectionInterface<Entity> {
    /**
     * Loads a cursor page within the current request.
     * @param args - Client query arguments.
     * @param options - Additional database scope and options.
     * @returns The requested page and its cursors.
     */
    static async find(
      args: ConnectionArgsInterface<Entity, Field>,
      options?: ConnectionFindOptions<Entity>,
    ): Promise<ConnectionResult<Entity>> {
      return await batcher.find(this, args, options);
    }

    /**
     * Loads a nested page, batching compatible reads in the same request.
     * @param parent - Parent entity with a primary key.
     * @param collection - Parent collection whose mapping and where condition apply.
     * @param args - Client query arguments.
     * @param options - Additional database scope and options.
     * @returns The requested page and its cursors.
     */
    static async findByParent<Parent extends BaseEntity>(
      parent: Parent,
      collection: ParentCollection<Entity, Parent>,
      args: ConnectionArgsInterface<Entity, Field>,
      options?: ConnectionFindOptions<Entity>,
    ): Promise<ConnectionResult<Entity>> {
      return await batcher.find(this, args, options, {
        parent,
        collection,
      });
    }

    /**
     * Counts matching nodes up to the connection count limit.
     * @param args - Client query arguments.
     * @param options - Additional database scope and options.
     * @returns The bounded count and its precision.
     */
    static async count(
      args: CountArgsInterface<Entity>,
      options?: ConnectionCountOptions<Entity>,
    ): Promise<Count> {
      return await batcher.count(this, args, options);
    }

    /**
     * Counts matching nodes for the specified parent.
     * @param parent - Parent entity with a primary key.
     * @param collection - Parent collection whose mapping and where condition apply.
     * @param args - Client query arguments.
     * @param options - Additional database scope and options.
     * @returns The bounded count and its precision.
     */
    static async countByParent<Parent extends BaseEntity>(
      parent: Parent,
      collection: ParentCollection<Entity, Parent>,
      args: CountArgsInterface<Entity>,
      options?: ConnectionCountOptions<Entity>,
    ): Promise<Count> {
      return await batcher.count(this, args, options, {
        parent,
        collection,
      });
    }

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
