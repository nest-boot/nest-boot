import type { EntityClass } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import type { FieldType } from "mikro-orm-filter-query-schema";

import {
  ConnectionBuilderOptions,
  ConnectionFieldOptions,
  FieldOptions,
} from "./interfaces/index.js";
import type { ConnectionBuildResult } from "./types/connection-build-result.type.js";
import {
  createBulkArgs,
  createConnection,
  createConnectionArgs,
  createCountArgs,
  createEdge,
  createFilter,
  createOrder,
} from "./utils/index.js";

// A later declaration of the same public field replaces the previous one.
type RegisterOrder<
  Orders,
  Name extends string,
  Target extends string,
  Sortable,
  Rest = Omit<Orders, Uppercase<Name>>,
> = Sortable extends true
  ? Rest & Record<Uppercase<Name>, Target>
  : [Name, Sortable] extends ["id", undefined]
    ? Rest & { ID: "id" }
    : Rest;

/**
 * Builder class for creating GraphQL connection types following the Relay specification.
 *
 * The ConnectionBuilder generates all necessary GraphQL types for cursor-based pagination:
 * - Connection type with edges and pageInfo
 * - Edge type with node and cursor
 * - ConnectionArgs type with first, last, after, before, orderBy, filter, and query
 * - CountArgs and BulkArgs with query and filter
 * - Order input type for sorting
 * - Filter scalar type for MongoDB-style filtering
 * @template Entity - The MikroORM entity type for the connection
 * @template Orders - Public order keys registered so far
 * @example Basic usage
 * ```typescript
 * import { ConnectionBuilder } from "@nest-boot/graphql-connection";
 * import { User } from "./user.entity.js";
 *
 * const { Connection, ConnectionArgs } = new ConnectionBuilder(User)
 *   .addField({ field: "name", type: "string", filterable: true, sortable: true })
 *   .addField({
 *     field: "created_at",
 *     replacement: "createdAt",
 *     type: "datetime",
 *     sortable: true,
 *   })
 *   .build();
 *
 * // In a domain service
 * const page = await Connection.find({ first: 10 });
 * ```
 * @example With custom filter options
 * ```typescript
 * const { Connection, ConnectionArgs } = new ConnectionBuilder(User, {
 *   filter: {
 *     maxDepth: 3,
 *     maxConditions: 10,
 *   },
 * })
 *   .addField({ field: "email", type: "string", filterable: true })
 *   .build();
 * ```
 */
export class ConnectionBuilder<
  Entity extends BaseEntity,
  Orders = { ID: "id" },
> {
  /**
   * Entity name for the connection.
   * @internal
   */
  private readonly entityName: EntityClass<Entity>["name"];

  /**
   * Connection builder options.
   * @internal
   */
  private readonly options: ConnectionBuilderOptions;

  /**
   * Every BaseEntity has an ID. An explicit addField call replaces this default.
   * @internal
   */
  private readonly fieldOptionsMap = new Map<
    string,
    ConnectionFieldOptions<Entity>
  >([["id", { field: "id", type: "string" }]]);

  /**
   * Creates a new ConnectionBuilder instance.
   * @param entityClass - The MikroORM entity class for this connection
   * @param options - Optional configuration for the connection builder
   */
  constructor(
    private readonly entityClass: EntityClass<Entity>,
    options?: Partial<ConnectionBuilderOptions>,
  ) {
    this.entityName = entityClass.name;

    this.options = {
      ...options,
      filter: {
        maxDepth: 5,
        maxConditions: 20,
        maxOrBranches: 5,
        maxArrayLength: 100,
        ...options?.filter,
      },
    };
  }

  /**
   * Adds a field configuration to the connection builder.
   * Only persisted, non-lazy scalar properties of this entity can be sortable.
   *
   * Fields can be configured for filtering, sorting, and searching.
   * The field type determines what filter operators are available.
   * @template Type - The field type used for filtering and cursor validation
   * @template Field - The target entity path in the entity
   * @template FieldName - The `snake_case` connection field name
   * @template Sortable - Whether the field is publicly sortable
   * @template Target - The target property for sorting
   * @template IsArray - Whether the field supports array operators
   * @param options - The field configuration options
   * @returns The builder instance for method chaining
   * @example
   * ```typescript
   * builder
   *   .addField({ field: "name", type: "string", filterable: true, searchable: true })
   *   .addField({ field: "age", type: "number", filterable: true, sortable: true })
   *   .addField({
   *     field: "is_active",
   *     replacement: "isActive",
   *     type: "boolean",
   *     filterable: true,
   *   })
   *   .addField({
   *     field: "created_at",
   *     replacement: "createdAt",
   *     type: "datetime",
   *     sortable: true,
   *   });
   * ```
   */
  addField<
    Type extends FieldType = never,
    const Field extends string = never,
    FieldName extends string = never,
    Sortable extends boolean | undefined = undefined,
    const Target extends string = FieldName,
    IsArray extends boolean = false,
  >(
    options: FieldOptions<Entity, Type, Field, FieldName, Target, IsArray> & {
      field: FieldName;
      sortable?: Sortable;
    },
  ) {
    // The registry stores callbacks for different field types in one map.
    this.fieldOptionsMap.set(
      options.field,
      options as ConnectionFieldOptions<Entity>,
    );
    return this as ConnectionBuilder<
      Entity,
      RegisterOrder<Orders, FieldName, Target, Sortable>
    >;
  }

  /**
   * Builds and returns all GraphQL types for the connection.
   *
   * The returned object contains both generic type references and
   * entity-specific named types (e.g., UserConnection, UserEdge).
   * @returns An object containing all generated connection types
   */
  build(): ConnectionBuildResult<Entity, { [K in keyof Orders]: Orders[K] }> {
    const Edge = createEdge(
      this.entityClass,
      this.entityName,
      this.options?.abstractEdge,
    );

    const { Order, OrderField } = createOrder(
      this.entityName,
      this.fieldOptionsMap,
    );

    const { Filter, filterQuerySchema } = createFilter(
      this.entityName,
      this.fieldOptionsMap,
      this.options?.filter,
    );

    const Connection = createConnection(
      this.entityClass,
      this.entityName,
      Edge,
      this.fieldOptionsMap,
      filterQuerySchema,
    );

    const CountArgs = createCountArgs(
      this.entityName,
      this.fieldOptionsMap,
      Filter,
      Connection,
    );
    const BulkArgs = createBulkArgs(
      this.entityName,
      this.fieldOptionsMap,
      Filter,
      Connection,
    );
    const ConnectionArgs = createConnectionArgs(
      this.entityName,
      this.fieldOptionsMap,
      Order,
      Filter,
      CountArgs,
    );

    return {
      Connection,
      ConnectionArgs,
      CountArgs,
      BulkArgs,
      Edge,
      Filter,
      filterQuerySchema,
      Order,
      OrderField,
      [`${this.entityName}Connection`]: Connection,
      [`${this.entityName}ConnectionArgs`]: ConnectionArgs,
      [`${this.entityName}BulkArgs`]: BulkArgs,
      [`${this.entityName}Edge`]: Edge,
      [`${this.entityName}Filter`]: Filter,
      [`${this.entityName}Order`]: Order,
      [`${this.entityName}OrderField`]: OrderField,
    } as ConnectionBuildResult<Entity, { [K in keyof Orders]: Orders[K] }>;
  }
}
