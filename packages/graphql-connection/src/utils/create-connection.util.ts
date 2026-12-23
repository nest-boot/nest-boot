import {
  type Collection,
  type EntityClass,
  type EntityKey,
  type FilterQuery,
  type Reference,
} from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import {
  Extensions,
  Field,
  fieldCostDefaults,
  ObjectType,
} from "@nest-boot/graphql";
import type { Type } from "@nestjs/common";
import { pluralize } from "inflection";
import type { ZodType } from "zod";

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
} from "../interfaces/index.js";
import type { Count } from "../objects/count.object.js";
import { PageInfo } from "../objects/index.js";
import type { ConnectionCountOptions } from "../types/connection-count-options.type.js";
import { estimateConnectionFilterCost } from "./estimate-connection-filter-cost.util.js";

type ParentEntity<T> =
  T extends Reference<infer Target> ? Target : Extract<T, BaseEntity>;

type ParentField<Entity, Parent extends BaseEntity> =
  | {
      [K in EntityKey<Entity>]: Parent extends ParentEntity<Entity[K]>
        ? K
        : never;
    }[EntityKey<Entity>]
  | {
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
 * @param entityClass - The MikroORM entity class
 * @param entityName - The name to use for the GraphQL type
 * @param EdgeClass - The Edge type class to use for edges
 * @param fieldOptionsMap - Map of field configurations
 * @param filterQuerySchema - Zod schema for validating filter queries
 * @returns A class implementing ConnectionInterface
 * @internal
 */
export function createConnection<Entity extends BaseEntity>(
  entityClass: EntityClass<Entity>,
  entityName: string,
  EdgeClass: Type<EdgeInterface<Entity>>,
  fieldOptionsMap: Map<string, ConnectionFieldOptions<Entity>>,
  filterQuerySchema: ZodType<FilterQuery<Entity>>,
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
    static async find<
      Hint extends string = never,
      Fields extends string = "*",
      Excludes extends string = never,
    >(
      args: ConnectionArgsInterface<Entity>,
      options?: ConnectionFindOptions<Entity, Hint, Fields, Excludes>,
    ): Promise<ConnectionResult<Entity>> {
      return await batcher.find(this, args, options);
    }

    /**
     * Loads a nested page, batching compatible reads in the same request.
     * @param parent - Parent entity with a primary key.
     * @param field - Node's many-to-one field or parent's collection.
     * @param args - Client query arguments.
     * @param options - Additional database scope and options.
     * @returns The requested page and its cursors.
     */
    static async findByParent<
      Parent extends BaseEntity,
      Hint extends string = never,
      Fields extends string = "*",
      Excludes extends string = never,
    >(
      parent: Parent,
      field: ParentField<Entity, Parent>,
      args: ConnectionArgsInterface<Entity>,
      options?: ConnectionFindOptions<Entity, Hint, Fields, Excludes>,
    ): Promise<ConnectionResult<Entity>> {
      return await batcher.find(this, args, options, {
        parent,
        field,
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
     * @param field - Node's many-to-one field or parent's collection.
     * @param args - Client query arguments.
     * @param options - Additional database scope and options.
     * @returns The bounded count and its precision.
     */
    static async countByParent<Parent extends BaseEntity>(
      parent: Parent,
      field: ParentField<Entity, Parent>,
      args: CountArgsInterface<Entity>,
      options?: ConnectionCountOptions<Entity>,
    ): Promise<Count> {
      return await batcher.count(this, args, options, {
        parent,
        field,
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
