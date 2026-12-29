import type { EntityClass, ObjectQuery } from "@mikro-orm/core";
import type { BaseEntity } from "@nest-boot/database";
import type { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";

import {
  BulkArgsInterface,
  ConnectionArgsInterface,
  CountArgsInterface,
  EdgeInterface,
  OrderFieldType,
  OrderFieldValue,
  OrderInterface,
} from "../interfaces/index.js";
import type { FilterQuerySchema } from "./filter-query-schema.type.js";
import type { GeneratedConnection } from "./generated-connection.type.js";

type SortField<Entity, Orders> = Extract<
  Orders[keyof Orders],
  OrderFieldValue<Entity>
>;

/**
 * The result of building a connection with ConnectionBuilder.
 *
 * Contains all the GraphQL types needed for cursor-based pagination,
 * including dynamic named types based on the entity name.
 * @template Entity - The entity type for the connection
 * @template Orders - Public order keys and their target properties
 */
export type ConnectionBuildResult<
  Entity extends BaseEntity,
  Orders = OrderFieldType<Entity>,
> = {
  /** The generated Connection object type class. */
  Connection: GeneratedConnection<Entity, SortField<Entity, Orders>>;
  /** The generated ConnectionArgs input type class. */
  ConnectionArgs: Type<
    ConnectionArgsInterface<Entity, SortField<Entity, Orders>>
  >;
  /** Search and filter arguments for the count query. */
  CountArgs: Type<CountArgsInterface<Entity>>;
  /** Search and filter arguments for bulk mutations. */
  BulkArgs: Type<BulkArgsInterface<Entity>>;
  /** The generated Edge object type class. */
  Edge: Type<EdgeInterface<Entity>>;
  /** GraphQL scalar type for filter queries. */
  Filter: GraphQLScalarType<ObjectQuery<Entity>>;
  /** Zod schema for validating filter query input. */
  filterQuerySchema: FilterQuerySchema<Entity>;
  /** The generated Order input type class. */
  Order: Type<OrderInterface<Entity, SortField<Entity, Orders>>>;
  /** Enum type for order fields. */
  OrderField: Orders;
} & Record<
  `${EntityClass<Entity>["name"]}Connection`,
  GeneratedConnection<Entity, SortField<Entity, Orders>>
> &
  Record<
    `${EntityClass<Entity>["name"]}ConnectionArgs`,
    Type<ConnectionArgsInterface<Entity, SortField<Entity, Orders>>>
  > &
  Record<
    `${EntityClass<Entity>["name"]}BulkArgs`,
    Type<BulkArgsInterface<Entity>>
  > &
  Record<`${EntityClass<Entity>["name"]}Edge`, Type<EdgeInterface<Entity>>> &
  Record<
    `${EntityClass<Entity>["name"]}Order`,
    Type<OrderInterface<Entity, SortField<Entity, Orders>>>
  > &
  Record<`${EntityClass<Entity>["name"]}OrderField`, Orders> &
  Record<
    `${EntityClass<Entity>["name"]}Filter`,
    GraphQLScalarType<ObjectQuery<Entity>>
  >;
